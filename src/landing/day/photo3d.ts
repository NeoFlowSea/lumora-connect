/* Real photographs with depth. Every scene is a photo and a grey depth map (white is near, black is the sky);
   the shader moves near things more than far ones, so when the page scrolls or the pointer moves, the camera
   seems to walk into the picture. Plain WebGL2, no library, so the design canvas can use the same file.

   The page has [data-view="name"] boxes, windows through which a scene is seen; each is drawn into its own
   rectangle of one fixed canvas. A view knows how far it has travelled over the screen (0 below, 1 above). */

export type View = { name: string; x: number; y: number; w: number; h: number; way: number };
export type Shot = { photo: string; depth: string; /** what must stay in sight when the picture is cropped, 0..1 */ focus: [number, number]; /** how strong the walk is */ walk?: number };

const VERT = `#version 300 es
in vec2 p; out vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D photo, depth;
uniform vec2 cover, focus, shift, px;
uniform float zoom, warm, dark, fade, time;
float D(vec2 u){ return texture(depth, u).r; }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 u = vec2(v.x, 1. - v.y);
  // crop like object-fit: cover around the focus, with a margin for the movement
  vec2 base = focus + (u - focus) * cover;
  vec2 eye = focus;
  // march along the ray through the depth map: near layers move with the full shift, the sky stays
  const int N = 40;
  float layer = 1.; vec2 at = base; float hit = 0.;
  for (int i = 0; i <= N; i++) {
    layer = 1. - float(i) / float(N);
    vec2 q = eye + (base - eye) / (1. + zoom * layer) - shift * layer;
    float d = D(q);
    if (d >= layer) {
      // the exact place between this step and the last one, by halving
      float lo = layer, hi = min(1., layer + 1. / float(N));
      for (int j = 0; j < 5; j++) {
        float m = (lo + hi) * .5;
        q = eye + (base - eye) / (1. + zoom * m) - shift * m;
        if (D(q) >= m) lo = m; else hi = m;
      }
      at = eye + (base - eye) / (1. + zoom * lo) - shift * lo; hit = d; break;
    }
    at = q; hit = d;
  }
  vec3 c = texture(photo, at).rgb;
  // air: the far things are a little paler, as they are in life
  float g = dot(c, vec3(.299, .587, .114));
  c = mix(c, vec3(g) * vec3(1.02, 1., .97) + .04, .10 * (1. - hit));
  c = mix(c, c * vec3(1.08, 1., .88), warm);
  c *= mix(1., .42, dark);
  // film grain, very light, moving
  c += (hash(gl_FragCoord.xy + fract(time) * 91.) - .5) * .022;
  o = vec4(c, 1.) * fade;
}`;

export function createViews(canvas: HTMLCanvasElement, shots: Record<string, Shot>) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!gl) throw new Error("no webgl2");
  const make = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(["photo", "depth", "cover", "focus", "shift", "px", "zoom", "warm", "dark", "fade", "time"].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform1i(U.photo, 0);
  gl.uniform1i(U.depth, 1);
  gl.enable(gl.SCISSOR_TEST);

  type Loaded = { photo: WebGLTexture; depth: WebGLTexture; ratio: number; born: number };
  const ready = new Map<string, Loaded>(), asked = new Set<string>();
  const texture = (img: ImageBitmap) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    return t;
  };
  const load = async (name: string) => {
    if (asked.has(name) || !shots[name]) return;
    asked.add(name);
    try {
      const get = (u: string) => fetch(u).then((r) => r.blob()).then((b) => createImageBitmap(b));
      const [a, b] = await Promise.all([get(shots[name].photo), get(shots[name].depth)]);
      ready.set(name, { photo: texture(a), depth: texture(b), ratio: a.width / a.height, born: performance.now() });
    } catch {
      asked.delete(name); // the network blinked: ask again on the next frame that needs it
      await new Promise((r) => setTimeout(r, 1500));
    }
  };

  let mx = 0, my = 0, last = 0, slow = 0, count = 0, cap = 1.5;
  /** draws all views; returns the names already visible, so the page can hide its stand-in pictures */
  function render(views: View[], w: number, h: number, time: number, pointer: [number, number], dark: number): string[] {
    const dt = Math.min(0.1, Math.max(0, time - last));
    last = time;
    // a weak graphics card gets fewer pixels rather than fewer frames
    if (dt > 0 && ++count > 40) {
      slow += (dt - slow) * 0.05;
      if (slow > 0.026 && cap > 0.75) (cap = Math.max(0.75, cap - 0.25)), (count = 0), (slow = 0);
    }
    const r = Math.min(window.devicePixelRatio || 1, cap), W = Math.round(w * r), H = Math.round(h * r);
    if (canvas.width !== W || canvas.height !== H) (canvas.width = W), (canvas.height = H);
    const k = 1 - Math.exp(-dt * 2.6);
    mx += (pointer[0] - mx) * k;
    my += (pointer[1] - my) * k;
    gl!.disable(gl!.SCISSOR_TEST);
    gl!.clearColor(0, 0, 0, 0);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.enable(gl!.SCISSOR_TEST);
    const shown: string[] = [];
    for (const s of views) {
      if (s.y > h * 1.8 || s.y + s.h < -h * 0.8) continue;
      void load(s.name);
      const t = ready.get(s.name);
      if (!t || s.y > h || s.y + s.h < 0) continue;
      const shot = shots[s.name], box = s.w / s.h;
      const x0 = Math.round(s.x * r), y0 = Math.round((h - s.y - s.h) * r), bw = Math.round(s.w * r), bh = Math.round(s.h * r);
      gl!.viewport(x0, y0, bw, bh);
      gl!.scissor(x0, y0, bw, bh);
      const m = 0.9; // the margin that the movement uses up
      const cx = (box > t.ratio ? 1 : box / t.ratio) * m, cy = (box > t.ratio ? t.ratio / box : 1) * m;
      const walk = shot.walk ?? 1;
      gl!.uniform2f(U.cover, cx, cy);
      gl!.uniform2f(U.focus, shot.focus[0], shot.focus[1]);
      gl!.uniform1f(U.zoom, (0.02 + s.way * 0.15) * walk);
      gl!.uniform2f(U.shift, (mx * 0.014 + Math.sin(time * 0.16) * 0.004) * walk, ((s.way - 0.5) * 0.034 + my * 0.007) * walk);
      gl!.uniform1f(U.dark, dark);
      gl!.uniform1f(U.warm, 0);
      gl!.uniform1f(U.time, time);
      const age = (performance.now() - t.born) / 700;
      gl!.uniform1f(U.fade, Math.min(1, age));
      gl!.activeTexture(gl!.TEXTURE0);
      gl!.bindTexture(gl!.TEXTURE_2D, t.photo);
      gl!.activeTexture(gl!.TEXTURE1);
      gl!.bindTexture(gl!.TEXTURE_2D, t.depth);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      gl!.activeTexture(gl!.TEXTURE0);
      if (age >= 1) shown.push(s.name);
    }
    return shown;
  }
  return {
    render,
    dispose() {
      ready.forEach((t) => (gl.deleteTexture(t.photo), gl.deleteTexture(t.depth)));
    },
  };
}
export type Views = ReturnType<typeof createViews>;
