import * as THREE from "three";
import { crossGeometry, daylight, glaze, starGeometry } from "./tiles";
import { DIAL, layDial, layFrieze, layMap, layPodium, layWall, type Layout, type Shape, type Slot } from "./shapes";
import { mosaic } from "./state";

/* One set of ceramic tiles for the whole page. They hang behind the text on a fixed canvas and are laid into
   the shape that the page asks for: elements with data-mosaic="wall|dial|map|podium|frieze". As the reader
   scrolls from one such element to the next, the same tiles fly over and are laid again. The scroll only starts
   a flight; it then plays to the end by itself, also when the reader has stopped, and scrolling back starts it
   the other way (owner, 29 Dec 2026). Laid tiles sit on the page, so they never trail behind the text. */

const COUNT = 236; // of each kind
const COLORS: Record<string, THREE.Color> = Object.fromEntries(
  Object.entries({ lapis: "#1b3fa8", deep: "#12235c", feruza: "#129a9f", white: "#eef0ea", saffron: "#f0a41c", anor: "#b5304a", mute: "#8fabbd" }).map(([k, v]) => [k, new THREE.Color(v)]),
);


/** seconds from one shape to the next */
const FLIGHT = 1.35;
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Kind = { mesh: THREE.InstancedMesh; field: THREE.InstancedBufferAttribute; paint: THREE.InstancedBufferAttribute; pic: THREE.InstancedBufferAttribute; misc: THREE.InstancedBufferAttribute; seed: Float32Array; flip: Float32Array; speed: Float32Array; until: Float32Array; lift: Float32Array };
type Anchor = { el: HTMLElement; shape: Shape; w: number; h: number; sets: [Slot[], Slot[]]; pitch: number; rect: DOMRect };

/** every tile gets a place: the list is ordered left to right, tiles without a place wait inside a neighbour */
function deal(list: Slot[]): Slot[] {
  const s = [...list].sort((a, b) => a.x + a.y * 0.35 - b.x - b.y * 0.35), n = Math.min(s.length, COUNT), out: Slot[] = [];
  let last = -1;
  for (let i = 0; i < COUNT; i++) {
    const k = Math.floor((i * n) / COUNT);
    out.push(k === last ? { ...s[k], s: 0 } : s[k]);
    last = k;
  }
  return out;
}

export function createMosaic(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 10, 6000);
  scene.environment = daylight(renderer);
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 7;
  sun.shadow.bias = -0.0006;
  sun.shadow.intensity = 0.8;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: 0x0c1c4a, opacity: 0.3 }));
  wall.receiveShadow = true;
  scene.add(sun, sun.target, wall, new THREE.AmbientLight(0xdfe9ff, 0.12));

  const uniforms = { uPhoto: { value: new THREE.Texture() as THREE.Texture }, uAspect: { value: 1.5 } };
  const kinds: Kind[] = [starGeometry(), crossGeometry()].map((g, k) => {
    const attr = (n: number, name: string) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    const field = attr(3, "aField"), paint = attr(3, "aPaint"), pic = attr(4, "aPic"), misc = attr(2, "aMisc");
    const mesh = new THREE.InstancedMesh(g, glaze(k as 0 | 1, uniforms), COUNT);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    const seed = Float32Array.from({ length: COUNT }, (_, i) => { const v = Math.sin((i + 1) * 78.233 + k * 41) * 43758.5453; return v - Math.floor(v); });
    return { mesh, field, paint, pic, misc, seed, flip: new Float32Array(COUNT), speed: new Float32Array(COUNT), until: new Float32Array(COUNT), lift: new Float32Array(COUNT) };
  });

  let vw = 0, vh = 0, dist = 0, anchors: Anchor[] = [], born = -1, still = 0, last = 0, lastKey = "", slow = 0, ratio = 1, dead = false;
  // where the tiles are on the way through the shapes: 2 is laid into the third one, 2.4 is flying to the fourth
  let at = -1, want = 0, told = -1;
  const mouse = { x: -9999, y: -9999, on: false, sx: 0, sy: 0 };
  const turn = { side: 0, from: 0, x: 0, y: 0, at: -1, auto: 0 };
  const loader = new THREE.TextureLoader();
  let shown = -1;

  function photo(i: number) {
    const list = mosaic.photos;
    if (!list.length) return Promise.resolve();
    const n = ((i % list.length) + list.length) % list.length;
    if (n === shown) return Promise.resolve();
    return new Promise<void>((ok) =>
      loader.load(list[n], (t) => {
        if (dead) return t.dispose();
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        uniforms.uPhoto.value.dispose();
        uniforms.uPhoto.value = t;
        shown = n;
        ok();
      }, undefined, () => ok()),
    );
  }

  function resize() {
    vw = document.documentElement.clientWidth;
    vh = canvas.clientHeight || window.innerHeight;
    ratio = Math.min(window.devicePixelRatio || 1, vw < 700 ? 2 : 1.75) * (slow > 1 ? 0.7 : 1);
    renderer.setPixelRatio(ratio);
    renderer.setSize(vw, vh, false);
    dist = vh / 2 / Math.tan((camera.fov * Math.PI) / 360);
    camera.aspect = vw / vh;
    camera.position.set(0, 0, dist);
    camera.near = dist * 0.2;
    camera.far = dist * 1.6;
    camera.updateProjectionMatrix();
    wall.scale.set(vw * 1.3, vh * 1.3, 1);
    const c = sun.shadow.camera, half = Math.max(vw, vh) * 0.62;
    c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = 1; c.far = dist * 2.4;
    c.updateProjectionMatrix();
    lastKey = "";
  }

  function build(a: Anchor) {
    const { w, h, el } = a, d = el.dataset;
    const want = Number(d.pitch) || 120, max = COUNT;
    const l: Layout =
      a.shape === "wall" ? layWall(w, h, { pitch: want, erode: d.erode ?? "", max: max * 0.92 })
      : a.shape === "frieze" ? layFrieze(w, h, want)
      : a.shape === "dial" ? layDial(w, h)
      : a.shape === "map" ? layMap(w, h, max)
      : layPodium(w, h, max);
    a.sets = [deal(l.stars), deal(l.crosses)];
    a.pitch = l.pitch;
  }

  /** look for the shapes on the page; call after the page changed */
  function scan() {
    const old = new Map(anchors.map((a) => [a.el, a]));
    anchors = [...document.querySelectorAll<HTMLElement>("[data-mosaic]")].filter((el) => el.offsetWidth > 0).map((el) => old.get(el) ?? { el, shape: el.dataset.mosaic as Shape, w: 0, h: 0, sets: [[], []], pitch: 1, rect: el.getBoundingClientRect() });
    lastKey = "";
    told = -1;
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), c1 = new THREE.Color(), c2 = new THREE.Color();

  function colour(a: Anchor, s: Slot, out: THREE.Color, out2: THREE.Color) {
    out.copy(COLORS[s.field]);
    out2.copy(COLORS[s.paint]);
    if (a.shape === "dial") {
      const on = clamp((mosaic.minutes / 300) * DIAL - s.tag);
      const now = s.tag === Math.min(DIAL - 1, Math.floor((mosaic.minutes / 300) * DIAL));
      out.lerp(COLORS[now ? "saffron" : "lapis"], on > 0 ? Math.min(1, on * 1.4) : 0);
      out2.lerp(COLORS[now ? "deep" : "white"], on > 0 ? Math.min(1, on * 1.4) : 0);
    } else if (a.shape === "map") {
      const n = mosaic.rounds[s.tag] ?? 0, hot = mosaic.region === s.tag;
      if (hot) { out.copy(COLORS.saffron); out2.copy(COLORS.deep); }
      else if (n > 2) { out.copy(COLORS.lapis); out2.copy(COLORS.white); }
      else if (n > 0) { out.copy(COLORS.feruza); out2.copy(COLORS.white); }
    }
  }

  /** turn the whole wall over, in a wave from this point of the screen */
  function flip(x = vw * 0.8, y = vh * 0.5) {
    turn.from = turn.side;
    turn.side = turn.side ? 0 : 1;
    turn.x = x; turn.y = y; turn.at = performance.now();
    turn.auto = 0;
    lastKey = "";
  }

  function frame(now: number) {
    if (dead || !anchors.length || !vw) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (born < 0) born = now;
    const age = (now - born) / 1000;

    // where the page is now
    let near = false;
    for (const a of anchors) {
      a.rect = a.el.getBoundingClientRect();
      if (Math.abs(a.rect.width - a.w) > 1 || Math.abs(a.rect.height - a.h) > 1) { a.w = a.rect.width; a.h = a.rect.height; build(a); lastKey = ""; }
      if (a.rect.bottom > -260 && a.rect.top < vh + 260) near = true;
    }
    // the next shape is called when its top is well on the screen and the one before is on its way out
    const called = (k: number, slack: number) => {
      const A = anchors[k - 1].rect, B = anchors[k].rect;
      return (B.top < vh * (0.74 + slack) && A.top + A.height / 2 < vh * (0.34 + slack)) || B.bottom < vh * (1 + slack);
    };
    want = Math.min(want, anchors.length - 1);
    while (want < anchors.length - 1 && called(want + 1, 0)) want++;
    while (want > 0 && !called(want, 0.07)) want--;
    if (at < 0) at = want;
    if (Math.abs(want - at) > 1) at = want - Math.sign(want - at); // a jump over several shapes plays only the last one
    at += Math.max(-dt / FLIGHT, Math.min(dt / FLIGHT, want - at));
    if (Math.abs(want - at) < 1e-4) at = want;
    const i = Math.min(Math.floor(at), anchors.length - 1), p = at - i;
    const A = anchors[i], B = anchors[Math.min(i + 1, anchors.length - 1)];
    // a shape far above or below the screen gives and takes its tiles just outside the edge
    const edge = (a: Anchor) => (a.rect.bottom < -vh * 0.2 ? -vh * 0.2 - a.rect.bottom : a.rect.top > vh * 1.2 ? vh * 1.2 - a.rect.top : 0);
    const offA = edge(A), offB = edge(B);
    // the page may show a caption only when its shape stands
    if (at !== told) { told = at; anchors.forEach((a, k) => a.el.toggleAttribute("data-laid", Math.abs(at - k) < 0.12)); }
    const moving = p > 0 && p < 1;
    mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 9);
    mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 9);
    const wallOn = (A.shape === "wall" && p < 0.6) || (B.shape === "wall" && p > 0.6);
    const loose = wallOn && near;
    const key = `${A.rect.top | 0},${B.rect.top | 0},${at.toFixed(4)},${mosaic.minutes.toFixed(1)},${mosaic.region},${mosaic.rounds.length},${mouse.on ? `${mouse.sx | 0},${mouse.sy | 0}` : ""}`;
    if (key !== lastKey || age < 3 || loose || (turn.at > 0 && now - turn.at < 3500)) still = 0; else still++;
    lastKey = key;
    if (still > 50) return;
    if (!near && !moving) { if (still < 2) { kinds.forEach((k) => (k.mesh.visible = false)); renderer.render(scene, camera); } return; }

    const back = -Math.max(A.pitch, B.pitch) * 0.16;
    wall.position.z = back;
    // the light leans a little with the pointer
    const lx = mouse.on ? (mouse.sx / vw - 0.5) * 0.35 : 0, ly = mouse.on ? (mouse.sy / vh - 0.5) * 0.25 : 0;
    sun.position.set((-0.42 + lx) * dist, (0.62 - ly) * dist, dist * 0.9);

    kinds.forEach((K, kind) => {
      K.mesh.visible = true;
      const from = A.sets[kind], to = B.sets[kind];
      for (let n = 0; n < COUNT; n++) {
        const a = from[n], b = to[n], r = K.seed[n], r2 = K.seed[(n * 7 + 3) % COUNT];
        const t = A === B ? 0 : ease(clamp(p * 1.7 - (r * 0.45 + (n / COUNT) * 0.25)));
        const ax = A.rect.left + a.x, ay = A.rect.top + a.y + offA, bx = B.rect.left + b.x, by = B.rect.top + b.y + offB;
        const arc = Math.sin(Math.PI * t);
        let x = mix(ax, bx, t) + arc * (r2 - 0.5) * vw * 0.12, y = mix(ay, by, t) + arc * (r - 0.5) * vh * 0.16;
        let z = mix(a.z, b.z, t) + arc * (60 + r * 240), s = mix(a.s, b.s, t);
        if (!a.s !== !b.s) s = Math.max(s, 0);
        let rz = mix(a.rz, b.rz, t), rx = 0, ry = 0;
        if (arc > 0) { rx = t * Math.PI * 2 * (r > 0.5 ? 1 : 0); ry = t * Math.PI * 2 * (r > 0.5 ? 0 : 1); rz += arc * (r2 - 0.5) * 2; }

        const wallNow = t < 0.5 ? A : B, slot = t < 0.5 ? a : b, free = slot.loose * (1 - arc);
        if (free > 0.02) {
          const w = now / 1000 + r * 40;
          y += Math.sin(w * 0.7) * 7 * free;
          rx += Math.sin(w * 0.5 + r) * 0.32 * free + (r - 0.5) * 0.7 * free;
          ry += Math.cos(w * 0.43) * 0.32 * free + (r2 - 0.5) * 0.7 * free;
        }
        // the wall is laid when the page opens: tiles arrive from the reader's side, right to left
        if (age < 3 && wallNow === anchors[0] && i === 0) {
          const k = clamp((age - 0.15 - r * 0.55 - (1 - clamp(x / vw)) * 0.75) / 1.05), g = 1 - Math.pow(1 - k, 4);
          z += (1 - g) * (260 + r2 * 520); y -= (1 - g) * (r - 0.2) * 260; x += (1 - g) * (r2 - 0.3) * 320;
          rx += (1 - g) * (r - 0.5) * 5; rz += (1 - g) * (r2 - 0.5) * 3; s *= clamp(k * 4);
        }
        // hovering turns a few tiles of the wall over; a click turns all of them
        let goal = 0, push = 0;
        if (wallNow.shape === "wall" && arc < 0.3) {
          if (mouse.on) {
            const d = Math.hypot(x - mouse.sx, y - mouse.sy) / wallNow.pitch;
            if (d < 1.05) K.until[n] = now + 900;
            push = Math.max(0, 1 - d / 2.6);
          }
          const since = turn.at < 0 ? 1e9 : now - turn.at - Math.hypot(x - turn.x, y - turn.y) * 0.95;
          const side = since > 0 ? turn.side : turn.from;
          goal = K.until[n] > now ? 1 - side : side;
          if (slot.loose > 0.3) goal = 0;
        } else if (wallNow.shape === "map" && mosaic.region >= 0 && slot.tag === mosaic.region) push = 0.9;
        const k = 70, damp = 12.5;
        K.speed[n] += ((goal - K.flip[n]) * k - K.speed[n] * damp) * dt;
        K.flip[n] += K.speed[n] * dt;
        K.lift[n] += (push - K.lift[n]) * Math.min(1, dt * 9);
        if (Math.abs(goal - K.flip[n]) > 0.002 || Math.abs(push - K.lift[n]) > 0.01) still = 0;
        ry += K.flip[n] * Math.PI;
        z += Math.abs(Math.sin(K.flip[n] * Math.PI)) * s * 0.55 + K.lift[n] * s * (wallNow.shape === "map" ? 0.7 : 0.16);

        // set by hand: no two tiles lie exactly flat
        rx += (r - 0.5) * 0.05; ry += (r2 - 0.5) * 0.05;
        // z moves a tile along the line of sight's perpendicular, so it keeps its place on the page
        const f = (dist - z) / dist, hold = 0.65;
        pos.set((x - vw / 2) * mix(1, f, hold), -(y - vh / 2) * mix(1, f, hold), z);
        q.setFromEuler(e.set(rx, ry, rz));
        scl.setScalar(Math.max(0.001, s));
        K.mesh.setMatrixAt(n, m.compose(pos, q, scl));

        colour(A, a, c1, c2);
        const j = n * 3, F = K.field.array as Float32Array, P = K.paint.array as Float32Array;
        F[j] = c1.r; F[j + 1] = c1.g; F[j + 2] = c1.b; P[j] = c2.r; P[j + 1] = c2.g; P[j + 2] = c2.b;
        if (t > 0) {
          colour(B, b, c1, c2);
          F[j] = mix(F[j], c1.r, t); F[j + 1] = mix(F[j + 1], c1.g, t); F[j + 2] = mix(F[j + 2], c1.b, t);
          P[j] = mix(P[j], c2.r, t); P[j + 1] = mix(P[j + 1], c2.g, t); P[j + 2] = mix(P[j + 2], c2.b, t);
        }
        (K.pic.array as Float32Array).set(slot.pic, n * 4);
        (K.misc.array as Float32Array)[n * 2] = r; (K.misc.array as Float32Array)[n * 2 + 1] = s;
      }
      K.mesh.instanceMatrix.needsUpdate = K.field.needsUpdate = K.paint.needsUpdate = K.pic.needsUpdate = K.misc.needsUpdate = true;
    });
    renderer.render(scene, camera);

    // a slow machine gets fewer pixels, once
    if (age > 3 && age < 9 && document.visibilityState === "visible") { slow += dt > 0.034 ? 0.05 : -0.02; slow = Math.max(0, slow); if (slow > 1 && ratio > 1) { slow = 2; resize(); } }
  }

  const move = (ev: PointerEvent) => { if (ev.pointerType === "touch") return; if (!mouse.on) { mouse.sx = ev.clientX; mouse.sy = ev.clientY; } mouse.on = true; mouse.x = ev.clientX; mouse.y = ev.clientY; };
  const leave = () => { mouse.on = false; mouse.x = mouse.y = -9999; };
  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
  resize();

  return {
    frame, scan, flip, photo,
    get side() { return turn.side; },
    destroy() {
      dead = true;
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      kinds.forEach((k) => { k.mesh.geometry.dispose(); (k.mesh.material as THREE.Material).dispose(); k.mesh.dispose(); });
      uniforms.uPhoto.value.dispose();
      renderer.dispose();
    },
  };
}
export type Mosaic = ReturnType<typeof createMosaic>;
