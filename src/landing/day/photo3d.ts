/* Real photographs with depth. Every scene is a photo, its depth (white is near, black is the sky) and a back
   plate: what the near things hide close to their edges. When the page scrolls or the pointer moves, the camera
   walks into the picture; where it looks past an edge, the back plate shows, so edges stay clean.
   The depth is built as geometry (tools/uz_depth.py): facades are planes, domes and towers are round, arches go
   in. The same shapes give the surfaces a direction, so a lamp can light them: the companion's lantern does.
   Plain WebGL2, no library, so the design canvas can use the same file.

   The page has [data-view="name"] boxes, windows through which a scene is seen; each is drawn into its own
   rectangle of one fixed canvas. A view knows how far it has travelled over the screen (0 below, 1 above). */

export type View = { name: string; x: number; y: number; w: number; h: number; way: number };
export type Shot = {
  photo: string;
  /** three pictures in one, one above the other: the depth, the depth of the back plate, where the edges are */
  depth: string;
  back: string;
  /** what must stay in sight when the picture is cropped, 0..1 */
  focus: [number, number];
  /** how strong the walk is */
  walk?: number;
  /** how much a lantern shows here: 1 at night, little by day */
  night?: number;
};
/** a lamp on the screen, in CSS pixels; `on` is its strength, 0..1 */
export type Lamp = { x: number; y: number; on: number; rgb: [number, number, number] };

const VERT = `#version 300 es
in vec2 p; out vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D photo, depth, back;
uniform vec2 cover, focus, shift, size, lamp;
uniform vec3 glow;
uniform float zoom, dark, fade, time, night;
float map(vec2 u, float n){ return texture(depth, vec2(u.x, (n + clamp(u.y, .001, .999)) / 3.)).r; }
float D(vec2 u){ return map(u, 0.); }
float B(vec2 u){ return map(u, 1.); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float lum(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
vec2 at(vec2 base, float layer){ return focus + (base - focus) / (1. + zoom * layer) - shift * layer; }
/** a slope without the cliffs: an edge of a wall is not a tilt of its face */
float slope(float a, float b){ float s = a - b; return s * (1. - smoothstep(.035, .07, abs(s))); }
void main(){
  vec2 u = vec2(v.x, 1. - v.y);
  // crop like object-fit: cover around the focus, with a margin for the movement
  vec2 base = focus + (u - focus) * cover;
  float tall = size.x / size.y * cover.y / cover.x; // the picture's width to its height
  // march along the ray through the depth: near layers move with the full shift, the sky stays
  const int N = 64;
  vec2 q = at(base, 0.); float hit = 0.; bool behind = false;
  for (int i = 0; i <= N; i++) {
    float layer = 1. - float(i) / float(N);
    q = at(base, layer);
    if (D(q) >= layer) {
      // the exact place between this step and the last one, by halving
      float lo = layer, hi = min(1., layer + 1. / float(N));
      for (int j = 0; j < 6; j++) {
        float m = (lo + hi) * .5;
        if (D(at(base, m)) >= m) lo = m; else hi = m;
      }
      q = at(base, lo); hit = lo;
      // a cliff close by, much higher than the ray: it went past an edge and sees what is behind it
      float top = lo + .015; vec2 edge = q;
      if (map(q, 2.) > .5) for (int j = 0; j < 8; j++) {
        float a = float(j) * .7854; vec2 s = q + vec2(cos(a), sin(a) * tall) * .0026; float d = D(s);
        if (d > top) { top = d; edge = s; behind = true; }
      }
      q = edge;
      break;
    }
  }
  // what lies past the edge, and how deep. It may still be in the photograph; if the near thing covers it there, the
  // back plate has it
  if (behind) { hit = B(q); q = at(base, hit); behind = D(q) > hit + .03; }
  vec3 c = behind ? texture(back, q).rgb : texture(photo, q).rgb;

  // which way the surface looks: the shape from the depth, the relief of tiles and bricks from the picture
  vec2 e = vec2(1., tall) * .0055, f = vec2(1.6) / vec2(textureSize(photo, 0));
  vec2 tilt = vec2(slope(D(q + vec2(e.x, 0.)), D(q - vec2(e.x, 0.))), slope(D(q + vec2(0., e.y)), D(q - vec2(0., e.y))));
  vec2 fine = vec2(lum(texture(photo, q + vec2(f.x, 0.)).rgb) - lum(texture(photo, q - vec2(f.x, 0.)).rgb), lum(texture(photo, q + vec2(0., f.y)).rgb) - lum(texture(photo, q - vec2(0., f.y)).rgb));
  float solid = smoothstep(.02, .08, hit);
  if (behind) { tilt = vec2(0.); fine = vec2(0.); }
  vec3 n = normalize(vec3(-tilt * 26. - fine * 1.15, 1.));

  // hollows are darker: the depth around compared with the depth here
  float deep = 0.;
  for (int j = 0; j < 6; j++) {
    float a = float(j) * 1.047 + .5; vec2 s = vec2(cos(a), sin(a)) * e * 3.4;
    deep += clamp((D(q + s) - hit) * 9., 0., 1.) * step(D(q + s) - hit, .2);
  }
  if (!behind) c *= 1. - .30 * (deep / 6.) * solid;

  // air: the far things are a little paler, as they are in life
  float g = lum(c);
  c = mix(c, vec3(g) * vec3(1.02, 1., .97) + .04, .10 * (1. - hit) * (1. - night * .7));
  c *= mix(1., .42, dark);

  // the lantern: it hangs a little in front of whatever is behind it
  vec2 px = u * size;
  float unit = min(size.x, size.y);
  vec3 toLamp = vec3(lamp - px, (max(D(at(focus + (lamp / size - focus) * cover, .5)), .3) + .16 - hit) * unit * .9);
  float dist = length(toLamp) / unit;
  vec3 l = normalize(toLamp);
  float lit = max(dot(n, l) * .8 + .2, 0.) / (1. + dist * dist * 20.);
  float shine = pow(max(dot(n, normalize(l + vec3(0., 0., 1.))), 0.), 26.) / (1. + dist * dist * 40.) * smoothstep(.05, .5, g);
  // bright stone takes less of it, or it would burn out
  c += ((c * 4.2 + .05) * lit + shine * .3) * glow * solid * (1. - .82 * smoothstep(.15, .9, g));

  // the stars of the photograph twinkle
  if (night > .5 && hit < .02) {
    float star = smoothstep(.10, .32, g - lum(textureLod(photo, q, 4.).rgb));
    c *= 1. + star * (.55 * sin(time * (1.4 + 2.6 * hash(floor(q * 90.))) + 40. * hash(floor(q * 90.) + 7.)) + .25);
  }
  // film grain, very light, moving
  c += (hash(gl_FragCoord.xy + fract(time) * 91.) - .5) * .02;
  o = vec4(clamp(c, 0., 1.), 1.) * fade;
}`;

export function createViews(canvas: HTMLCanvasElement, shots: Record<string, Shot>) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" })!;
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
  const U = Object.fromEntries(["photo", "depth", "back", "cover", "focus", "shift", "size", "lamp", "glow", "zoom", "dark", "fade", "time", "night"].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform1i(U.photo, 0);
  gl.uniform1i(U.depth, 1);
  gl.uniform1i(U.back, 2);
  gl.enable(gl.SCISSOR_TEST);

  type Loaded = { maps: WebGLTexture[]; ratio: number; born: number };
  const ready = new Map<string, Loaded>(), asked = new Set<string>();
  const texture = (img: ImageBitmap, mips: boolean) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    return t;
  };
  const load = async (name: string) => {
    if (asked.has(name) || !shots[name]) return;
    asked.add(name);
    try {
      const get = (u: string) => fetch(u).then((r) => r.blob()).then((b) => createImageBitmap(b));
      const { photo, depth, back } = shots[name], [a, b, c] = await Promise.all([get(photo), get(depth), get(back)]);
      gl.activeTexture(gl.TEXTURE0);
      ready.set(name, { maps: [texture(a, true), texture(b, false), texture(c, false)], ratio: a.width / a.height, born: performance.now() });
    } catch {
      asked.delete(name); // the network blinked: ask again on the next frame that needs it
      await new Promise((r) => setTimeout(r, 1500));
    }
  };

  let mx = 0, my = 0, last = 0, slow = 0, count = 0, cap = 1.5;
  /** draws all views; returns the names already visible, so the page can hide its stand-in pictures */
  function render(views: View[], w: number, h: number, time: number, pointer: [number, number], dark: number, lamp?: Lamp): string[] {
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
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    const shown: string[] = [];
    for (const s of views) {
      if (s.y > h * 1.8 || s.y + s.h < -h * 0.8) continue;
      void load(s.name);
      const t = ready.get(s.name);
      if (!t || s.y > h || s.y + s.h < 0) continue;
      const shot = shots[s.name], box = s.w / s.h, night = shot.night ?? 0;
      const x0 = Math.round(s.x * r), y0 = Math.round((h - s.y - s.h) * r), bw = Math.round(s.w * r), bh = Math.round(s.h * r);
      gl.viewport(x0, y0, bw, bh);
      gl.scissor(x0, y0, bw, bh);
      const m = 0.88; // the margin that the movement uses up
      const cx = (box > t.ratio ? 1 : box / t.ratio) * m, cy = (box > t.ratio ? t.ratio / box : 1) * m;
      const walk = shot.walk ?? 1;
      gl.uniform2f(U.cover, cx, cy);
      gl.uniform2f(U.focus, shot.focus[0], shot.focus[1]);
      gl.uniform2f(U.size, s.w, s.h);
      gl.uniform1f(U.zoom, (0.03 + s.way * 0.24) * walk);
      gl.uniform2f(U.shift, (mx * 0.022 + Math.sin(time * 0.16) * 0.006) * walk, ((s.way - 0.5) * 0.046 + my * 0.01) * walk);
      gl.uniform1f(U.dark, dark);
      gl.uniform1f(U.night, night);
      gl.uniform1f(U.time, time);
      const on = lamp ? lamp.on * (0.12 + 0.88 * Math.max(night, dark)) : 0;
      gl.uniform2f(U.lamp, lamp ? lamp.x - s.x : 0, lamp ? lamp.y - s.y : 0);
      gl.uniform3f(U.glow, ...((lamp?.rgb ?? [0, 0, 0]).map((v) => v * on) as [number, number, number]));
      const age = (performance.now() - t.born) / 700;
      gl.uniform1f(U.fade, Math.min(1, age));
      t.maps.forEach((map, i) => (gl.activeTexture(gl.TEXTURE0 + i), gl.bindTexture(gl.TEXTURE_2D, map)));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (age >= 1) shown.push(s.name);
    }
    return shown;
  }
  return {
    render,
    dispose() {
      ready.forEach((t) => t.maps.forEach((m) => gl.deleteTexture(m)));
    },
  };
}
export type Views = ReturnType<typeof createViews>;
