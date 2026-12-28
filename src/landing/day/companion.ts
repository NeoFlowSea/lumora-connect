/* The companion: it travels down the page together with the reader and shows the site (owner, 28 Dec 2026).
   Two looks share one behaviour, so they can be compared live: "fairy" is a pari from Uzbek folk tales with a
   lantern, "cursor" is an ordinary mouse pointer that acts the same way.

   While the page moves, it flies along on the screen, nose first; when the page rests, it goes to the nearest
   thing worth seeing, points at it and says a word or two. Left alone it sits down on the edge of the
   nearest picture ([data-perch]); a click makes it twirl. It never takes clicks from the page.

   Things to show: [data-guide] is a heading (data-block: the text it belongs to), [data-spot="0.7 0.5"] a point
   inside a picture, in shares of its size, data-side the side to stand on. data-say is what to say there.

   Plain WebGL2 without React, so the design canvas uses the same file. The drawings are public/guide: poses in
   one sheet and a wing; wings beat, cloth and braids sway and the lantern flickers in the code below. */

export type Look = "fairy" | "cursor";
type Rect = { x: number; y: number; w: number; h: number };
type Stop = Rect & { el: HTMLElement; right: number; say: string; spot: boolean; side: 1 | -1; perch: Rect | null };
type PoseName = "wave" | "show" | "sit" | "dive" | "up" | "twirl";
type P2 = [number, number];
type Pose = { uv: number[]; at: P2; chest: P2; head: P2; lamp: P2; wings: [root: P2, near: number, far: number, size: number] };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
};
const ease = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);

/** all points are pixels of the original drawing, where the fairy is about 480 tall; `uv` is the place in the sheet.
    Wings: where they grow, the turn of the near and the far one, their size. */
const POSES: Record<PoseName, Pose> = {
  wave: { uv: [16, 16, 340, 487], at: [88, 13], chest: [292, 165], head: [303, 62], lamp: [394, 292], wings: [[300, 150], -0.12, 0.05, 0.5] },
  show: { uv: [372, 16, 391, 484], at: [571, 14], chest: [796, 165], head: [776, 62], lamp: [911, 292], wings: [[806, 150], -0.12, 0.05, 0.5] },
  sit: { uv: [779, 16, 326, 474], at: [71, 522], chest: [262, 665], head: [256, 580], lamp: [215, 705], wings: [[266, 655], -0.15, 0.1, 0.48] },
  dive: { uv: [16, 519, 426, 432], at: [1065, 22], chest: [1262, 292], head: [1212, 262], lamp: [1102, 402], wings: [[1286, 262], -0.95, -0.35, 0.52] },
  up: { uv: [458, 519, 345, 540], at: [593, 469], chest: [741, 660], head: [752, 580], lamp: [885, 776], wings: [[752, 648], 0.12, 0.2, 0.52] },
  twirl: { uv: [819, 519, 437, 507], at: [1057, 503], chest: [1262, 625], head: [1248, 552], lamp: [1460, 660], wings: [[1262, 612], -0.2, 0.0, 0.52] },
};
const SHEET: P2 = [1400, 1075];
const WING = { size: 640, root: [41, 353] as P2 };
const TALL = 480;

const VERT = `#version 300 es
in vec2 p; in vec2 t; in vec4 c; uniform vec2 view; out vec2 u; out vec4 k;
void main(){ u = t; k = c; gl_Position = vec4(p.x / view.x * 2. - 1., 1. - p.y / view.y * 2., 0., 1.); }`;
const FRAG = `#version 300 es
precision mediump float; in vec2 u; in vec4 k; uniform sampler2D s; out vec4 o; void main(){ o = texture(s, u) * k; }`;

export type CompanionOptions = {
  canvas: HTMLCanvasElement;
  /** the speech bubble; its text and place are set here, its look by CSS through data-look */
  bubble: HTMLElement;
  /** a layer at the top of the page (or of `root`) for the frames around headings */
  layer: HTMLElement;
  fairy: string;
  wing: string;
  look: Look;
  /** a scrolling box to live in; without it, the page */
  root?: HTMLElement;
  /** what it answers to a click, in turn */
  pokes: () => string[];
  /** under the fixed header */
  roof: () => number;
};

export function createCompanion(o: CompanionOptions) {
  const { canvas, bubble, layer, root } = o;
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true })!;
  if (!gl) throw new Error("no webgl2");
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const view = gl.getUniformLocation(prog, "view");
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  (["p", "t", "c"] as const).forEach((n, i) => {
    const l = gl.getAttribLocation(prog, n);
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, i === 2 ? 4 : 2, gl.FLOAT, false, 32, i * 8);
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const texture = (src: TexImageSource, premultiply: boolean) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    return t;
  };
  const paint = (size: number, f: (c: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    f(c.getContext("2d")!);
    return texture(c, true);
  };
  /** left half: a soft round light; right half: a spark with four rays */
  const light = paint(256, (c) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 62);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    c.translate(192, 64);
    c.fillStyle = "#fff";
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 9 : 58, a = (i * Math.PI) / 4;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.fill();
    g = c.createRadialGradient(0, 0, 0, 0, 0, 26);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(-30, -30, 60, 60);
  });
  /** the ordinary pointer, tip at 40,30 */
  const arrow = paint(256, (c) => {
    const p = new Path2D("M40 30V172L73 141L95 192L119 182L97 132H141Z");
    c.lineJoin = "round";
    c.shadowColor = "rgba(10,14,50,.42)";
    c.shadowBlur = 16;
    c.shadowOffsetY = 9;
    c.strokeStyle = "#fff";
    c.lineWidth = 20;
    c.stroke(p);
    c.shadowColor = "transparent";
    const g = c.createLinearGradient(40, 30, 120, 190);
    g.addColorStop(0, "#3f7be0");
    g.addColorStop(1, "#14307a");
    c.fillStyle = c.strokeStyle = g;
    c.lineWidth = 5;
    c.stroke(p);
    c.fill(p);
    // the lit left edge
    c.strokeStyle = "rgba(255,255,255,.5)";
    c.lineWidth = 4;
    c.stroke(new Path2D("M48 52V148"));
  });
  let sheet: WebGLTexture | null = null, wing: WebGLTexture | null = null, dead = false;
  const get = (u: string) => fetch(u).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: "premultiply" }));
  const load = (tries = 3) => {
    Promise.all([get(o.fairy), get(o.wing)])
      .then(([a, b]) => {
        if (dead) return;
        wing = texture(b, false);
        sheet = texture(a, false);
      })
      .catch(() => tries && !dead && setTimeout(() => load(tries - 1), 2000));
  };
  load();

  /* ---------- drawing ---------- */

  let verts: number[] = [];
  const flush = (t: WebGLTexture) => {
    if (!verts.length) return;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, verts.length / 8);
    verts = [];
  };
  type Colour = [number, number, number, number]; // premultiplied
  const mesh = (n: number, uv: (a: number, b: number) => P2, at: (a: number, b: number) => P2, c: Colour) => {
    const g: number[][] = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) g.push([...at(i / n, j / n), ...uv(i / n, j / n), ...c]);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const q = j * (n + 1) + i;
        verts.push(...g[q], ...g[q + 1], ...g[q + n + 1], ...g[q + 1], ...g[q + n + 2], ...g[q + n + 1]);
      }
  };
  /** a light (0) or a spark (1) around a point */
  const glow = (kind: 0 | 1, x: number, y: number, r: number, turn: number, rgb: string | number[], a: number, body = 1) => {
    const [R, G, B] = rgb as number[], s = Math.sin(turn) * r, c = Math.cos(turn) * r;
    mesh(1, (u, v) => [(kind + u) * 0.5, v * 0.5], (u, v) => {
      const p = u * 2 - 1, q = v * 2 - 1;
      return [x + p * c - q * s, y + p * s + q * c];
    }, [R * a, G * a, B * a, a * body]);
  };

  /* ---------- the page ---------- */

  const W = () => (root ? root.clientWidth : document.documentElement.clientWidth);
  const H = () => (root ? root.clientHeight : window.innerHeight);
  const top = () => (root ? root.scrollTop : window.scrollY);
  const full = () => (root ?? document.documentElement).scrollHeight;
  const edge = () => (root ? root.getBoundingClientRect() : { left: 0, top: 0 });

  /** the box of the visible words. Copies in other languages (Stable) are aria-hidden and do not count. */
  const words = (el: HTMLElement): Rect | null => {
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent?.trim() || n.parentElement?.closest('[aria-hidden="true"]')) continue;
      range.selectNodeContents(n);
      for (const c of range.getClientRects()) (l = Math.min(l, c.left)), (t = Math.min(t, c.top)), (r = Math.max(r, c.right)), (b = Math.max(b, c.bottom));
    }
    return r > l ? { x: l, y: t, w: r - l, h: b - t } : null;
  };
  let stops: Stop[] = [], open: [number, number][] = [], frames = new Map<HTMLElement, { el: HTMLElement; on: number }>(), dirty = true, measured = 0, moved = 0;
  const measure = (now: number) => {
    dirty = false;
    measured = now;
    const e = edge(), up = top() - e.top, w = W(), phone = w < 768, scope = root ?? document;
    open = Array.from(scope.querySelectorAll<HTMLElement>("[data-view]:not(:has([data-guide]))")).map((v) => {
      const r = v.getBoundingClientRect();
      return [r.top + up, r.bottom + up];
    });
    stops = [];
    const ledge = (el: HTMLElement): Rect | null => {
      const r = el.closest("li, section")?.querySelector("[data-perch]")?.getBoundingClientRect();
      return r && r.width ? { x: r.left - e.left, y: r.top + up, w: r.width, h: r.height } : null;
    };
    scope.querySelectorAll<HTMLElement>("main [data-guide], main [data-spot]").forEach((el) => {
      const say = el.dataset.say ?? "";
      if (el.dataset.spot) {
        const r = el.getBoundingClientRect(), [x, y] = el.dataset.spot.split(" ").map(Number);
        const px = r.left - e.left + r.width * x;
        stops.push({ el, x: px, y: r.top + up + r.height * y, w: 0, h: 0, right: px, say, spot: true, side: el.dataset.side === "left" ? -1 : 1, perch: null });
        return;
      }
      const b = words(el);
      if (!b) return;
      const block = el.closest<HTMLElement>("[data-block]"), all = (block && words(block)) || b;
      const right = Math.max(b.x + b.w + 16, phone ? 0 : all.x + all.w) - e.left;
      stops.push({ el, x: b.x - e.left, y: b.y + up, w: b.w, h: b.h, right, say, spot: false, side: 1, perch: ledge(el) });
      let f = frames.get(el);
      if (!f) {
        f = { el: document.createElement("div"), on: 0 };
        f.el.className = el.closest("[data-view], [data-night]") ? "day-frame day-frame-light" : "day-frame";
        frames.set(el, f);
        layer.append(f.el);
      }
      const pad = phone ? 8 : 16, left = Math.max(5, b.x - e.left - pad), end = Math.min(w - 5, b.x - e.left + b.w + pad);
      Object.assign(f.el.style, { left: `${left}px`, top: `${b.y + up - pad * 0.7}px`, width: `${end - left}px`, height: `${b.h + pad * 1.4}px` });
    });
    frames.forEach((f, el) => {
      if (stops.some((s) => s.el === el)) return;
      f.el.remove();
      frames.delete(el);
    });
  };

  /* ---------- its mind ---------- */

  let look = o.look, x = NaN, y = 0, vx = 0, vy = 0, last = 0, born = 0;
  let speed = 0, before = top(), moving = false, still = 0, rushed = 0, stop: Stop | null = null, came = 0, there = false;
  let pose: PoseName = "wave", old: PoseName = "wave", posed = -9, face = 1, want = 1, lean = 0, flap = 0;
  let turn = 0, squash = 0, ring = -9, twirl = -9, near = false, poked = 0, greeted = false;
  let said: HTMLElement | null = null, words0 = "", until = 0, shown = 0, bw = 0, bh = 0;
  const heard = new WeakSet<HTMLElement>();
  type Dust = { x: number; y: number; vx: number; vy: number; age: number; life: number; r: number; spark: boolean; blue: boolean; turn: number };
  let dust: Dust[] = [], owed = 0;
  let mx = -999, my = -999;

  let docked = false; // in the lower corner of a phone
  const size = () => (W() < 768 ? 122 : clamp(H() * 0.27, 170, 232));
  const speak = (t: string, now: number, long = 3400) => {
    if (!t) return;
    words0 = bubble.textContent = t;
    until = now + long + t.length * 28;
    bw = bubble.offsetWidth;
    bh = bubble.offsetHeight;
  };
  const puff = (n: number, power: number) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = power * (0.3 + Math.random());
      dust.push({ x, y: y + top(), vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.7 + Math.random() * 0.9, r: 3 + Math.random() * 6, spark: Math.random() < 0.45, blue: Math.random() < 0.3, turn: Math.random() * 3 });
    }
  };
  const poke = (now: number) => {
    twirl = ring = now / 1000;
    vy -= 420;
    puff(look === "fairy" ? 46 : 18, 190);
    const list = o.pokes();
    if (list.length) speak(list[poked++ % list.length], now, 2200);
  };

  const onMove = (e: PointerEvent) => {
    const r = edge();
    if (e.pointerType === "mouse") (mx = e.clientX - r.left), (my = e.clientY - r.top);
  };
  const onClick = (e: MouseEvent) => {
    const r = edge();
    if ((e.target as HTMLElement).closest?.("a, button, input, select, textarea, [role=button]")) return;
    if (Math.hypot(e.clientX - r.left - x, e.clientY - r.top - y) < size() * 0.45) poke(performance.now());
  };
  const stale = () => (dirty = true);
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("click", onClick);
  window.addEventListener("resize", stale);
  const ro = new ResizeObserver(stale);
  ro.observe(root ?? document.body);
  const lang = new MutationObserver(stale);
  lang.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  document.fonts?.ready.then(stale);

  /** where to stand by a stop, on the screen */
  const place = (s: Stop, w: number, h: number, big: number): P2 => {
    const phone = w < 768, sy = s.y - top();
    docked = false;
    if (look === "cursor") {
      if (s.spot) return [s.x + s.side * 14, sy + 10];
      if (!phone) return [Math.min(s.x + s.w + 22, w - 40), sy + s.h * 0.62];
      if (w - s.right > 50) return [s.right + 2, sy + s.h - 40];
      docked = true;
      return [w - 78, h - 160];
    }
    if (s.spot) return [clamp(s.x + s.side * big * 0.62, big * 0.45, w - big * 0.45), sy];
    if (phone) {
      // on a phone text takes the whole width: beside a short heading or above a long one, and if there is no
      // room under the header, in the lower corner, pointing up
      const feet = sy + (w - s.right > big * 0.72 ? s.h + 4 : -8);
      if (feet - big > o.roof()) return [w - big * 0.42, feet - big * 0.68];
      docked = true;
      return [w - big * 0.42, h - 76 - big * 0.78];
    }
    return [Math.min(s.right + big * 0.52, w - big * 0.42), clamp(sy + s.h * 0.5, o.roof() + big * 0.36, h - big * 0.7)];
  };

  function think(now: number, dt: number) {
    const w = W(), h = H(), scroll = top(), big = size(), t = now / 1000, phone = w < 768;
    speed += ((dt ? (scroll - before) / dt : 0) - speed) * ease(dt, 7);
    if (Math.abs(scroll - before) > 0.5) moved = now;
    before = scroll;
    if (dirty || (now - moved < 1600 && now - measured > 500)) measure(now);
    const fast = Math.abs(speed);
    if (fast > 90) rushed = now;
    if (!moving && fast > 170) moving = true;
    // a wheel turns in jerks: the flight goes on through the short pauses between them
    if (moving && now - rushed > 420) (moving = false), (still = now);

    // the nearest thing worth seeing that is comfortably on the screen
    let best: Stop | null = null, score = Infinity;
    for (const s of stops) {
      const c = s.y + s.h / 2 - scroll;
      if (c < o.roof() + 20 || c > h - (phone ? 130 : 90)) continue;
      const d = Math.abs(c - h * 0.42) - (s.el === stop?.el ? 70 : 0) + (scroll < 40 && s === stops[0] ? -999 : 0);
      if (d < score) (score = d), (best = s);
    }
    if (best?.el !== stop?.el) (came = now), (there = false);
    stop = best;

    // where to be
    const mid = scroll + h * 0.5, free = open.some(([a, b]) => mid > a && mid < b);
    const wave = Math.sin(scroll / 430 + 0.8);
    const lane: P2 = [w * (free ? 0.5 + wave * 0.3 : phone ? 0.86 : 0.8 + wave * 0.09), h * (phone ? 0.42 : 0.47) + Math.sin(scroll / 310) * h * 0.06];
    let [gx, gy] = moving || !stop ? lane : place(stop, w, h, big);
    const idle = now - Math.max(moved, came, twirl * 1000, still);
    // left alone, it sits down: on the upper edge of the picture beside the text if that is in sight, else in the air
    const sits = look === "fairy" && !moving && !!stop && !stop.spot && idle > 6000, perch = sits && !phone ? stop!.perch : null;
    if (perch && perch.y - scroll - big * 0.6 > o.roof() && perch.y - scroll < h - big * 0.5 && perch.w > big) (gx = perch.x + big * 0.55), (gy = perch.y - scroll - big * 0.29);
    if (Number.isNaN(x)) {
      x = w + big;
      y = h * 0.2;
      born = now;
    }
    const pull = sits ? 26 : moving ? 30 : 21, damp = 2 * Math.sqrt(pull) * (look === "cursor" ? 0.78 : 0.9);
    const n = Math.ceil(dt / 0.008) || 1, q = dt / n;
    for (let i = 0; i < n; i++) {
      vx += ((gx - x) * pull - vx * damp) * q;
      vy += ((gy - y) * pull - vy * damp) * q;
      x += vx * q;
      y += vy * q;
    }
    const away = Math.hypot(gx - x, gy - y);
    if (!there && !moving && stop && away < 36) {
      there = true;
      ring = look === "cursor" ? t : ring;
      if (!heard.has(stop.el)) {
        heard.add(stop.el);
        said = stop.el;
        speak(stop.el.dataset.say ?? "", now);
      }
    }
    if (moving && said && now > shown + 500) until = Math.min(until, now + 500);
    const close = Math.hypot(mx - x, my - y) < big * 0.4;
    if (close && !near && t - twirl > 2.5 && !moving) (twirl = t), puff(look === "fairy" ? 22 : 8, 120);
    near = close;

    // the pose; each is held for a moment, so they never flicker
    let next: PoseName = "show";
    const bottom = scroll > full() - h - 6 && scroll > 40;
    if (t - twirl < 1.25) next = "twirl";
    else if (moving) next = speed > 40 ? "dive" : speed < -40 ? "up" : pose === "up" ? "up" : "dive";
    else if (sits && away < 70) next = "sit";
    else if (docked && stop && greeted) next = "up";
    else if ((!greeted && there && now - came < 5200) || (bottom && !stop)) next = "wave";
    else if (vy < -260) next = "up";
    if (moving) greeted = true;
    if (next !== pose && t - posed > 0.3) (old = pose), (pose = next), (posed = t);
    want = pose === "show" && stop?.side === -1 ? -1 : moving && Math.abs(vx) > 60 ? (vx > 0 ? -1 : 1) : moving ? want : 1;
    face += (want - face) * ease(dt, 9);

    // dust stays where it fell, on the page
    owed += dt * (look === "fairy" ? 9 + Math.min(70, fast * 0.05 + Math.hypot(vx, vy) * 0.05) : Math.min(26, fast * 0.02));
    while (owed > 1) {
      owed--;
      if (dust.length < 240 && now - born > 200) dust.push({ x: x + (Math.random() - 0.5) * big * 0.5, y: y + scroll + (Math.random() - 0.2) * big * 0.5, vx: (Math.random() - 0.5) * 34 - vx * 0.06, vy: 10 + Math.random() * 26, age: 0, life: 0.9 + Math.random() * 1.3, r: 2 + Math.random() * 5, spark: Math.random() < 0.4, blue: Math.random() < 0.25, turn: Math.random() * 3 });
    }
    dust = dust.filter((d) => (d.age += dt) < d.life);
    for (const d of dust) (d.vx *= 1 - dt * 1.6), (d.vy += (16 - d.vy) * dt * 1.4), (d.x += d.vx * dt), (d.y += d.vy * dt);

    frames.forEach((g, el) => {
      const on = !moving && stop?.el === el && now - came > 150 ? 1 : 0;
      if (g.on === on) return;
      g.on = Math.abs(on - g.on) < 0.01 ? on : g.on + (on - g.on) * ease(dt, on ? 4 : 7);
      g.el.style.opacity = g.on.toFixed(3);
    });
  }

  /* ---------- the two looks ---------- */

  function fairy(t: number, dt: number, big: number, alpha: number) {
    if (!sheet || !wing) return;
    const k = (big / TALL) * (0.6 + 0.4 * smooth((t * 1000 - born) / 500)), fast = Math.hypot(vx, vy);
    const bx = x + Math.sin(t * 0.9) * 3, by = y + (pose === "sit" ? 0 : Math.sin(t * 1.9) * 5 - Math.max(0, Math.sin(flap)) * 2.5);
    // slow, wide beats while hovering, quick ones on the way up, a glide on the way down
    flap += dt * (pose === "dive" ? 7 : pose === "up" ? 15 : pose === "sit" ? 2.4 : 8.5 + Math.min(5, fast * 0.012));
    lean += ((pose === "sit" ? 0 : clamp(vx / 1500, -0.3, 0.3)) - lean) * ease(dt, 6);
    const spin = pose === "twirl" ? Math.cos(smooth((t - twirl) / 1.1) * Math.PI * 2) : 1;
    const fade = clamp((t - posed) / 0.2);

    const draw = (name: PoseName, a: number) => {
      if (a <= 0) return;
      const p = POSES[name], side0 = face * spin;
      // never quite edge-on: a drawing seen from its edge would look like paper
      const sx = (side0 < 0 ? -1 : 1) * Math.max(0.34, Math.abs(side0));
      const rot = lean + (name === "dive" ? -0.42 * Math.sign(face) : 0) + (name === "sit" ? Math.sin(t * 1.3) * 0.03 : Math.sin(t * 1.2) * 0.025);
      const c = Math.cos(rot), s = Math.sin(rot);
      const put = (u: number, v: number): P2 => {
        const px = (u - p.chest[0]) * k * sx, py = (v - p.chest[1]) * k;
        return [bx + px * c - py * s, by + px * s + py * c];
      };
      const col: Colour = [a, a, a, a];
      const beat = (lag: number) => (name === "dive" ? 0.45 + 0.22 * Math.sin(flap - lag) : name === "sit" ? 0.75 + 0.2 * Math.sin(flap - lag) : 0.5 + 0.55 * Math.sin(flap - lag));
      const [r, one, two, ws] = p.wings;
      for (const [side, tilt, m] of [[-1, two, 0.9], [1, one, 1]] as const) {
        mesh(8, (u, v) => [u, v], (u, v) => {
          const wx = u * WING.size - WING.root[0], wy = v * WING.size - WING.root[1], d = Math.hypot(wx, wy) / 560;
          // the outer part follows a little later, so the wing bends
          const fold = Math.cos(beat(d * 0.9)), up = -Math.sin(beat(d * 0.9)) * 50 * d;
          const ct = Math.cos(tilt), st = Math.sin(tilt), ax = wx * (0.25 + 0.75 * fold), ay = wy + up;
          // in the dive both wings lie back over the shoulders
          const flip = name === "dive" ? 1 : side;
          return put(r[0] + flip * (ax * ct - ay * st) * ws * m, r[1] + (ax * st + ay * ct) * ws * m);
        }, side < 0 ? [a * 0.86, a * 0.9, a * 0.96, a * 0.9] : [a * 0.94, a * 0.94, a * 0.94, a * 0.94]);
      }
      flush(wing!);
      // the lantern hangs straight down whatever she does, and swings a little
      const hook: P2 = [p.lamp[0], p.lamp[1] - 56], hangs = -rot * Math.sign(sx) + (Math.sin(t * 2.2) * 0.07 + clamp(vx / 2600, -0.25, 0.25)) * Math.sign(sx);
      const ch = Math.cos(hangs), sh = Math.sin(hangs);
      const hung = (u: number, v: number): P2 => [hook[0] + (u - hook[0]) * ch - (v - hook[1]) * sh, hook[1] + (u - hook[0]) * sh + (v - hook[1]) * ch];
      const [lx, ly] = put(...hung(...p.lamp)), hot = 0.8 + 0.12 * Math.sin(t * 11) + 0.08 * Math.sin(t * 17.3);
      glow(0, lx, ly, 150 * k, 0, [1, 0.74, 0.28], 0.62 * a * hot, 0.7);
      flush(light);
      const dx = clamp(-vx * 0.03 * Math.sign(sx), -26, 26), dy = clamp(-(vy + speed * 0.35) * 0.022, -24, 24);
      const sway = (u: number, v: number): P2 => {
        const d = Math.hypot(u - p.chest[0], v - p.chest[1]);
        const m = smooth((d - 60) / 190) * smooth((Math.hypot(u - p.head[0], v - p.head[1]) - 62) / 60);
        return [(Math.sin(t * 3 - d * 0.021) * 6.5 + dx) * m, (Math.cos(t * 2.5 - d * 0.017 + u * 0.01) * 5 + dy) * m];
      };
      const [ux, uy, uw, uh] = p.uv, hang = sway(...p.lamp);
      mesh(22, (u, v) => [(ux + u * uw) / SHEET[0], (uy + v * uh) / SHEET[1]], (u, v) => {
        const px = p.at[0] + u * uw, py = p.at[1] + v * uh, [ox, oy] = sway(px, py);
        // the lantern is metal: it moves whole
        const stiff = 1 - smooth((Math.hypot(px - p.lamp[0], py - p.lamp[1]) - 44) / 40);
        const [hx, hy] = stiff > 0 ? hung(px, py) : [px, py];
        return put(px + ox + (hx - px + hang[0] - ox) * stiff, py + oy + (hy - py + hang[1] - oy) * stiff);
      }, col);
      flush(sheet!);
      glow(0, lx, ly, 52 * k, 0, [1, 0.86, 0.5], 0.5 * a * hot, 0.15);
      flush(light);
    };
    if (fade < 1) draw(old, alpha * (1 - smooth((fade - 0.2) / 0.5)));
    draw(pose, alpha * smooth((fade - 0.15) * 2));
  }

  function pointer(t: number, dt: number, big: number, alpha: number) {
    const fast = Math.hypot(vx, vy + speed * 0.6);
    // at rest the usual slant; on the way it looks where it goes: down with the reader, up on the way back
    const base = -2.034, heading = !moving ? base : Math.atan2(pose === "up" ? -900 : 900, vx * 1.1);
    let goal = heading - base;
    if (!moving && pose === "twirl") goal = turn;
    while (goal - turn > Math.PI) goal -= 2 * Math.PI;
    while (goal - turn < -Math.PI) goal += 2 * Math.PI;
    turn += (goal - turn) * ease(dt, 8);
    if (!moving && t - twirl < 0.75) turn += dt * 8.4;
    squash += (clamp(fast / 5200, 0, 0.16) - squash) * ease(dt, 8);
    const press = 1 - 0.2 * Math.sin(clamp((t - ring) / 0.34) * Math.PI);
    const k = ((big * 0.46) / 200) * press * (0.4 + 0.6 * smooth((t * 1000 - born) / 400)), a = turn + base;
    const tip: P2 = [x + Math.sin(t * 0.9) * 2.5, y + Math.sin(t * 1.9) * 4];
    const r = clamp((t - ring) / 0.65);
    if (r < 1) {
      for (let i = 0; i < 14; i++) {
        const g = (i / 14) * 6.283, d = 12 + smooth(r) * 34;
        glow(0, tip[0] + Math.cos(g) * d, tip[1] + Math.sin(g) * d, 5 * (1 - r) + 1.5, 0, [0.16, 0.42, 0.9], alpha * (1 - r));
      }
      flush(light);
    }
    const c = Math.cos(turn), s = Math.sin(turn), ca = Math.cos(a), sa = Math.sin(a);
    mesh(1, (u, v) => [u, v], (u, v) => {
      let px = (u * 256 - 40) * k, py = (v * 256 - 30) * k;
      [px, py] = [px * c - py * s, px * s + py * c];
      // longer along the way, thinner across
      const al = px * ca + py * sa, ac = -px * sa + py * ca, L = al * (1 + squash), C = ac * (1 - squash * 0.7);
      return [tip[0] + L * ca - C * sa, tip[1] + L * sa + C * ca];
    }, [alpha, alpha, alpha, alpha]);
    flush(arrow);
  }

  function talk(now: number, dt: number, big: number) {
    const on = words0 && now < until && there !== undefined ? 1 : 0;
    shown = on ? shown || now : 0;
    const w = W(), h = H(), phone = w < 768;
    let bx: number, by: number;
    if (look === "cursor" && !phone) (bx = x + big * 0.24), (by = y + big * 0.4);
    else if (phone) (bx = look === "cursor" ? x - bw * 0.7 : x - big * 0.4 - bw), (by = docked || !stop || stop.spot ? y - big * 0.3 - bh : Math.min(y - big * 0.3, stop.y - top() - bh - 10));
    else (bx = x + big * 0.36), (by = y - big * 0.4);
    if (!phone && look === "fairy" && bx + bw > w - 14) (bx = x - bw / 2), (by = y + big * 0.72);
    bx = clamp(bx, 10, Math.max(10, w - bw - 10));
    by = clamp(by, o.roof(), h - bh - (phone ? 84 : 14));
    bubble.style.transform = `translate(${bx.toFixed(1)}px, ${by.toFixed(1)}px) scale(${on ? 1 : 0.9})`;
    bubble.style.opacity = `${on}`;
    void dt;
  }

  function tick(now: number) {
    const dt = clamp((now - last) / 1000, 0, 0.05), w = W(), h = H();
    last = now;
    if (!h || !w) return;
    const r = Math.min(window.devicePixelRatio || 1, 2), cw = Math.round(w * r), ch = Math.round(h * r);
    if (canvas.width !== cw || canvas.height !== ch) (canvas.width = cw), (canvas.height = ch);
    think(now, dt);
    const t = now / 1000, big = size(), scroll = top();
    gl.viewport(0, 0, cw, ch);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(view, w, h);
    for (const d of dust) {
      const a = smooth(d.age / 0.12) * (1 - smooth(d.age / d.life)), rgb = look === "cursor" || d.blue ? [0.2, 0.55, 0.92] : [0.93, 0.62, 0.12];
      const k = w < 768 ? 0.75 : 1;
      glow(0, d.x, d.y - scroll, d.r * 1.9 * k, 0, rgb, a * 0.5, 0.7);
      if (d.spark) glow(1, d.x, d.y - scroll, d.r * 1.35 * k, d.turn + d.age, look === "cursor" || d.blue ? [0.75, 0.93, 1] : [1, 0.9, 0.6], a * (0.6 + 0.4 * Math.sin(d.age * 16)), 0.9);
    }
    flush(light);
    if (look === "fairy") fairy(t, dt, big, 1);
    else pointer(t, dt, big, 1);
    talk(now, dt, big);
  }

  bubble.dataset.look = look;
  return {
    tick,
    setLook(next: Look) {
      if (next === look) return;
      look = next;
      bubble.dataset.look = next;
      born = performance.now();
      stops.forEach((s) => heard.delete(s.el));
      came = born;
      there = greeted = false;
      puff(54, 210);
    },
    /** for checks */
    state: () => ({ look, x, y, pose, face, moving, stop: stop?.el.textContent?.slice(0, 30) ?? null, say: bubble.style.opacity === "1" ? words0 : "", dust: dust.length, ready: !!sheet }),
    dispose() {
      dead = true;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("click", onClick);
      window.removeEventListener("resize", stale);
      ro.disconnect();
      lang.disconnect();
      frames.forEach((f) => f.el.remove());
      for (const x of [light, arrow, sheet, wing]) x && gl.deleteTexture(x);
    },
  };
}
export type Companion = ReturnType<typeof createCompanion>;
