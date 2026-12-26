import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* The 3D background of the site pages: a toy Uzbek city on a plate, a star-shaped sun, clouds, the flag's
   crescent, and the things of a hackathon day. Plain three.js without React, so the design canvas can use
   the same file. It is loaded on demand (Scene.tsx); until then, and without WebGL, the flat sky shows.

   Two worlds are drawn into one transparent canvas:
   - "air": 1 unit = 1 px at z = 0, so things can stand exactly where the page has a [data-prop] box;
   - "city": its own units and camera. `ground` is the y on the screen where the plate's top edge lies, so
     the city scrolls together with the block it belongs to. */

export type Prop = { kind: string; x: number; y: number; w: number; h: number; turn: number };
export type Frame = {
  hour: number;
  dark: boolean;
  w: number;
  h: number;
  scroll: number;
  /** seconds, for what moves by itself */
  time: number;
  /** pointer from the middle of the screen, -1..1 */
  px: number;
  py: number;
  /** null: the city is off the screen */
  ground: number | null;
  props: Prop[];
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (v: number) => {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ---------- colours of the day ---------- */

type Light = [number, string, number, string, string, number]; // hour, sun, its strength, sky, ground, strength
const LIGHTS: Light[] = [
  [8, "#ffc9b0", 2.5, "#ffe3ee", "#c79ac0", 1.7],
  [9.5, "#ffe9cf", 2.8, "#eef1ff", "#a9b4d8", 1.8],
  [12, "#fff6e6", 3.0, "#e4f1ff", "#b3c3d6", 1.9],
  [16, "#ffe6bd", 2.9, "#f3ecff", "#c3b3cf", 1.8],
  [17, "#ffc079", 2.9, "#ffe6bd", "#c08a86", 1.6],
  [18.3, "#ff8f63", 2.6, "#ffb9a0", "#84547f", 1.3],
  [19.2, "#8f86e8", 0.9, "#6a5cae", "#2a2260", 1.0],
  [20.2, "#a9b4ff", 0.75, "#4a4aa0", "#17164a", 0.9],
  [24, "#a9b4ff", 0.7, "#41418f", "#131240", 0.85],
];
function lightAt(h: number) {
  let i = 0;
  while (i < LIGHTS.length - 2 && h > LIGHTS[i + 1][0]) i++;
  const a = LIGHTS[i], b = LIGHTS[i + 1], k = clamp((h - a[0]) / (b[0] - a[0]));
  const c = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), k);
  return { sun: c(a[1], b[1]), power: a[2] + (b[2] - a[2]) * k, sky: c(a[3], b[3]), low: c(a[4], b[4]), fill: a[5] + (b[5] - a[5]) * k };
}

/* ---------- shapes ---------- */

const rbox = (w: number, h: number, d: number, r = 0.12) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

/** eight-pointed star of the tilework, as a flat outline */
function starShape(r: number, inner = 0.7654) {
  const s = new THREE.Shape();
  for (let i = 0; i < 16; i++) {
    const q = i % 2 ? r * inner : r, a = (i * Math.PI) / 8;
    if (i) s.lineTo(q * Math.sin(a), q * Math.cos(a));
    else s.moveTo(q * Math.sin(a), q * Math.cos(a));
  }
  s.closePath();
  return s;
}
const slab = (s: THREE.Shape, depth: number, bevel: number) => {
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 20 });
  g.translate(0, 0, -depth / 2);
  return g;
};
const turned = (pts: [number, number][], n = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);

/** an onion dome with ribs, standing on y = 0 */
function domeGeo(r: number, low = false) {
  const curve = low
    ? new THREE.CubicBezierCurve(new THREE.Vector2(r, 0), new THREE.Vector2(r, r * 0.55), new THREE.Vector2(r * 0.5, r * 0.8), new THREE.Vector2(0.001, r * 0.86))
    : new THREE.CubicBezierCurve(new THREE.Vector2(r * 0.94, 0), new THREE.Vector2(r * 1.32, r * 0.95), new THREE.Vector2(r * 0.42, r * 1.3), new THREE.Vector2(0.001, r * 1.72));
  const g = new THREE.LatheGeometry(curve.getPoints(26), 96);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), f = 1 + 0.035 * Math.abs(Math.cos(a * (low ? 16 : 12)));
    p.setX(i, x * f);
    p.setZ(i, z * f);
  }
  g.computeVertexNormals();
  return g;
}

/** a portal: a wall with a pointed arch cut into it, standing on y = 0 */
function portalGeo(w: number, h: number, d: number, k = 0.27) {
  const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(([x, y]) => new THREE.Vector2(x, y)));
  const a = w * k, hole = new THREE.Path();
  hole.moveTo(-a, 0.02);
  hole.lineTo(-a, h * 0.52);
  hole.quadraticCurveTo(-a, h * 0.7, 0, h * 0.83);
  hole.quadraticCurveTo(a, h * 0.7, a, h * 0.52);
  hole.lineTo(a, 0.02);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 16 });
  g.translate(0, 0, -d / 2);
  return g;
}

/** collects geometry by material and joins it, so the whole city is a handful of draw calls */
class Kit {
  parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const c = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(c.attributes)) if (k !== "position" && k !== "normal") c.deleteAttribute(k);
    c.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
    this.parts.set(m, [...(this.parts.get(m) ?? []), c]);
    return this;
  }
  build(shadow = true) {
    const g = new THREE.Group();
    this.parts.forEach((list, m) => {
      const mesh = new THREE.Mesh(mergeGeometries(list), m);
      mesh.castShadow = mesh.receiveShadow = shadow;
      g.add(mesh);
      list.forEach((x) => x.dispose());
    });
    return g;
  }
}

const clay = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...o });

/* ---------- the city ---------- */

function buildCity() {
  const sand = clay("#f0cfa4"), brick = clay("#d9a273"), cream = clay("#fff1dd"), rose = clay("#f2a48c"), tile = clay("#1e4fa3", { roughness: 0.45 });
  const turq = clay("#27a3b4", { roughness: 0.38 }), white = clay("#ffffff"), green = clay("#5c9c74"), dark = clay("#2a2f63"), plate = clay("#f7dfbf"), road = clay("#d5b893"), hill = clay("#b7a3d6");
  const lamp = clay("#46508c", { emissive: "#ffc85a", emissiveIntensity: 0, roughness: 0.4 });
  const k = new Kit();

  // the plate the city stands on
  k.add(rbox(92, 1.5, 21, 0.7), plate, 0, -0.75, -2.5);
  k.add(rbox(92, 0.06, 2.1, 0.03), road, 0, 0.02, 5.2);

  const minaret = (x: number, z: number, h: number) => {
    k.add(turned([[0.78, 0], [0.76, h * 0.1], [0.5, h * 0.8], [0.72, h * 0.83], [0.74, h * 0.88], [0.5, h * 0.89], [0.46, h * 0.96], [0.001, h * 0.96]], 28), brick, x, 0, z);
    for (const t of [0.22, 0.4, 0.58]) k.add(new THREE.CylinderGeometry(0.76 - t * 0.33, 0.78 - t * 0.33, h * 0.045, 28), tile, x, h * t, z);
    k.add(domeGeo(0.5), turq, x, h * 0.96, z);
  };
  const dome = (x: number, z: number, y: number, r: number) => {
    k.add(new THREE.CylinderGeometry(r * 0.98, r * 1.02, r * 0.75, 40), sand, x, y + r * 0.37, z);
    k.add(new THREE.CylinderGeometry(r * 1.03, r * 1.03, r * 0.16, 40), tile, x, y + r * 0.62, z);
    k.add(domeGeo(r), turq, x, y + r * 0.72, z);
    k.add(new THREE.SphereGeometry(r * 0.09, 12, 10), lamp, x, y + r * 2.5, z);
  };
  const madrasa = (x: number, z: number, w: number, h: number) => {
    k.add(portalGeo(w, h, 1.5), sand, x, 0, z);
    // the blue tile lining and the lit niche behind the arch
    k.add(portalGeo(w * 0.84, h * 0.93, 0.14, 0.33), tile, x, 0, z + 0.8);
    k.add(rbox(w * 0.6, h * 0.8, 0.2, 0.05), lamp, x, h * 0.4, z - 0.62);
    k.add(rbox(w * 0.98, h * 0.05, 1.75, 0.05), tile, x, h * 1.0, z);
    for (const s of [-1, 1]) {
      k.add(rbox(w * 0.62, h * 0.5, 1.5, 0.08), sand, x + s * w * 0.8, h * 0.25, z - 0.2);
      for (const i of [-0.5, 0.5]) k.add(portalGeo(w * 0.24, h * 0.36, 0.12, 0.34), tile, x + s * w * 0.8 + i * w * 0.3, 0.06, z + 0.6);
    }
  };
  const block = (x: number, z: number, w: number, h: number, m: THREE.Material, d = 2.6) => {
    k.add(rbox(w, h, d, 0.16), m, x, h / 2, z);
    k.add(rbox(w * 0.4, 0.5, d * 0.4, 0.08), white, x + w * 0.15, h + 0.2, z);
    const cols = Math.floor((w - 0.3) / 0.62), rows = Math.floor((h - 0.7) / 0.86);
    for (let c = 0; c < cols; c++)
      for (let r = 0; r < rows; r++) k.add(new THREE.BoxGeometry(0.32, 0.46, 0.08), (c * 7 + r * 5 + Math.round(x)) % 4 ? lamp : dark, x + (c - (cols - 1) / 2) * 0.62, 0.95 + r * 0.86, z + d / 2);
  };
  const tree = (x: number, z: number, s = 1, tall = false) => {
    k.add(new THREE.CylinderGeometry(0.08 * s, 0.11 * s, 0.8 * s, 8), brick, x, 0.4 * s, z);
    const g = new THREE.IcosahedronGeometry(0.62 * s, 3);
    g.scale(tall ? 0.62 : 1, tall ? 2.3 : 1.05, tall ? 0.62 : 1);
    k.add(g, green, x, (tall ? 1.9 : 1.25) * s, z);
  };

  // Registan on the left
  madrasa(-13.6, -1, 4.6, 6.2);
  dome(-17.4, -3.4, 2.6, 1.7);
  dome(-9.8, -3.4, 2.6, 1.7);
  minaret(-20.4, 0.4, 9.6);
  minaret(-7.3, 0.4, 8.2);
  // new Tashkent in the middle
  block(-4.4, -3.4, 2.7, 5.4, cream);
  block(-1.6, -4.6, 2.2, 8.6, white);
  // the TV tower on its three legs
  k.add(turned([[0.62, 0], [0.34, 5], [0.26, 10.4], [0.001, 10.4]], 20), white, 2.1, 0, -3.4);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5, leg = new THREE.CylinderGeometry(0.13, 0.2, 6.5, 10);
    leg.rotateX(-0.27);
    leg.translate(0, 3.1, 1.05);
    k.add(leg, white, 2.1, 0, -3.4, 0, a);
  }
  k.add(turned([[0.001, 0], [0.9, 0.25], [1.0, 0.6], [0.5, 1], [0.001, 1]], 28), tile, 2.1, 6.2, -3.4);
  k.add(new THREE.CylinderGeometry(0.93, 0.93, 0.18, 28), lamp, 2.1, 6.65, -3.4);
  k.add(turned([[0.001, 0], [0.5, 0.15], [0.5, 0.5], [0.001, 0.6]], 24), rose, 2.1, 9.4, -3.4);
  k.add(new THREE.CylinderGeometry(0.03, 0.12, 4, 10), white, 2.1, 12.2, -3.4);
  block(5.0, -3.8, 2.9, 4.4, rose);
  // Chorsu bazaar
  k.add(new THREE.CylinderGeometry(3.3, 3.4, 1.3, 56), cream, 10, 0.65, -1.8);
  for (let i = 0; i < 11; i++) {
    const a = -1.25 + i * 0.25;
    k.add(portalGeo(0.62, 1.05, 0.12, 0.34), tile, 10 + Math.sin(a) * 3.38, 0.05, -1.8 + Math.cos(a) * 3.38, 0, a);
  }
  k.add(domeGeo(3.5, true), turq, 10, 1.3, -1.8);
  k.add(new THREE.CylinderGeometry(0.42, 0.5, 0.5, 20), cream, 10, 4.4, -1.8);
  k.add(domeGeo(0.44), turq, 10, 4.62, -1.8);
  block(15, -3.6, 2.5, 7.2, cream);
  block(17.9, -4.4, 2.4, 4.8, white);
  madrasa(22.6, -1.4, 3.9, 5.2);
  dome(26, -3.6, 2.2, 1.5);
  minaret(28.6, 0.2, 8.6);
  block(-24.6, -3.6, 2.8, 4.6, rose);
  block(-27.8, -4.2, 2.4, 6.6, cream);
  for (const [x, z, s, t] of [[-22.4, 2.4, 1, 0], [-18.2, 2.7, 0.9, 1], [-17, 3.2, 1.1, 0], [-9.6, 2.9, 1, 1], [-8.4, 3.3, 0.8, 0], [-5.2, 1.6, 1.1, 0], [-3.1, 2.4, 0.9, 1], [-0.2, 2.2, 1, 0], [4.2, 1.8, 1.1, 1], [5.6, 2.6, 0.95, 0], [14, 2.3, 1, 0], [16.2, 2.8, 1.1, 1], [18.8, 2.2, 0.9, 0], [26.3, 2.6, 1.05, 0], [-26, 2.4, 1, 1]] as const) tree(x, z, s, !!t);
  // the Chimgan hills
  for (const [x, r, y] of [[-30, 11, 0.42], [-17, 13, 0.5], [-3, 11, 0.4], [9, 14, 0.52], [23, 12, 0.44], [35, 11, 0.4]] as const) {
    const g = new THREE.ConeGeometry(r, r * y * 1.6, 7, 6);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(p.getX(i) * 1.7 + p.getZ(i)) * 0.28);
    g.computeVertexNormals();
    k.add(g, hill, x, r * y * 0.72 - 0.6, -13.5, 0, x);
  }

  // a Damas, the small van that is on every street, drives along the front
  const van = new Kit();
  van.add(rbox(1.75, 0.82, 0.8, 0.16), white, 0, 0.72, 0);
  van.add(rbox(1.5, 0.34, 0.84, 0.08), dark, -0.03, 0.86, 0);
  van.add(new THREE.BoxGeometry(0.05, 0.14, 0.6), lamp, 0.87, 0.5, 0);
  for (const x of [-0.52, 0.52]) for (const z of [-0.36, 0.36]) van.add(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 18), dark, x, 0.22, z, Math.PI / 2);
  const damas = van.build();

  return { city: k.build(), damas, lamp };
}

/* ---------- things in the air: 1 unit = the size of the box they stand in ---------- */

function buildProps() {
  const ink = clay("#22235e", { roughness: 0.5 }), lamp = clay("#ffc53d", { roughness: 0.6 }), blue = clay("#2f63c4", { roughness: 0.55 }), white = clay("#ffffff"), rose = clay("#f58e72"), tea = clay("#a8572a", { roughness: 0.25 });
  const make = (f: (k: Kit) => void) => {
    const k = new Kit();
    f(k);
    return k.build(false);
  };
  const star = slab(starShape(0.13), 0.04, 0.015);
  const bracket = (k: Kit, s: number, x: number, y: number, z: number) => {
    for (const d of [-1, 1]) k.add(rbox(0.17, 0.045, 0.04, 0.02), lamp, x, y + d * 0.055, z, 0, 0, s * d * 0.75);
  };
  return {
    // a pass on a ribbon
    checkin: make((k) => {
      for (const s of [-1, 1]) k.add(rbox(0.07, 0.5, 0.03, 0.015), blue, s * 0.12, 0.36, -0.03, 0, 0, s * -0.42);
      k.add(rbox(0.6, 0.68, 0.09, 0.07), lamp, 0, -0.14, 0).add(rbox(0.16, 0.05, 0.12, 0.02), ink, 0, 0.13, 0);
      for (const [x, y] of [[-0.13, -0.05], [0.13, -0.05], [-0.13, -0.31]]) k.add(rbox(0.17, 0.17, 0.05, 0.03), ink, x, y, 0.04).add(rbox(0.06, 0.06, 0.05, 0.02), lamp, x, y, 0.055);
      for (const [x, y] of [[0.08, -0.26], [0.18, -0.36], [0.18, -0.24], [0.08, -0.37]]) k.add(rbox(0.07, 0.07, 0.05, 0.015), ink, x, y, 0.04);
    }),
    // the case in an envelope
    opening: make((k) => {
      k.add(rbox(0.68, 0.6, 0.04, 0.03), white, 0, 0.17, -0.03);
      for (const [y, w] of [[0.36, 0.44], [0.27, 0.34], [0.18, 0.44]]) k.add(rbox(w, 0.035, 0.03, 0.012), blue, (w - 0.44) / 2, y, 0);
      const tri = (pts: number[][]) => slab(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), 0.04, 0.02);
      k.add(rbox(0.88, 0.58, 0.06, 0.04), rose, 0, -0.17, -0.09);
      k.add(tri([[-0.41, 0.08], [-0.41, -0.43], [0.02, -0.17]]), rose, 0, 0, 0.03).add(tri([[0.41, 0.08], [0.41, -0.43], [-0.02, -0.17]]), rose, 0, 0, 0.03);
      k.add(tri([[-0.41, -0.44], [0.41, -0.44], [0, -0.1]]), rose, 0, 0, 0.075).add(star, lamp, 0, -0.17, 0.12);
    }),
    // an open laptop
    work1: make((k) => {
      k.add(rbox(1, 0.06, 0.62, 0.03), white, 0, -0.3, 0.2).add(rbox(0.84, 0.02, 0.3, 0.01), ink, 0, -0.265, 0.13).add(rbox(0.24, 0.02, 0.14, 0.01), blue, 0, -0.265, 0.4);
      const lid = new Kit();
      lid.add(rbox(1, 0.66, 0.05, 0.04), white, 0, 0.33, 0).add(rbox(0.9, 0.56, 0.03, 0.02), ink, 0, 0.33, 0.025);
      bracket(lid, 1, -0.17, 0.34, 0.05);
      bracket(lid, -1, 0.17, 0.34, 0.05);
      lid.parts.forEach((list, m) => list.forEach((g) => k.add(g, m, 0, -0.28, -0.1, -0.24)));
    }),
    // tea in a piala
    break: make((k) => {
      k.add(turned([[0.001, -0.36], [0.2, -0.36], [0.2, -0.28], [0.36, -0.14], [0.48, 0.12], [0.5, 0.2], [0.46, 0.2], [0.43, 0.11], [0.3, -0.12], [0.001, -0.2]], 56), white);
      k.add(turned([[0.335, -0.165], [0.352, -0.155], [0.468, 0.075], [0.455, 0.085]], 56), blue);
      k.add(new THREE.CylinderGeometry(0.425, 0.41, 0.02, 48), tea, 0, 0.1, 0);
      for (let i = 0; i < 16; i++) k.add(new THREE.SphereGeometry(0.022, 10, 8), lamp, Math.sin((i / 16) * 6.283) * 0.475, 0.12, Math.cos((i / 16) * 6.283) * 0.475);
    }),
    // the prototype on a phone
    work2: make((k) => {
      k.add(rbox(0.52, 1, 0.09, 0.07), ink).add(rbox(0.45, 0.86, 0.04, 0.03), white, 0, 0, 0.035);
      k.add(slab(starShape(0.15), 0.05, 0.02), lamp, 0, 0.16, 0.07).add(rbox(0.34, 0.1, 0.05, 0.04), blue, 0, -0.32, 0.055);
      k.add(rbox(0.34, 0.045, 0.03, 0.015), rose, 0, -0.1, 0.055).add(rbox(0.22, 0.045, 0.03, 0.015), rose, -0.06, -0.18, 0.055);
    }),
    // the microphone
    pitch: make((k) => {
      k.add(new THREE.SphereGeometry(0.23, 36, 28), rose, 0, 0.32, 0).add(new THREE.TorusGeometry(0.225, 0.035, 12, 44), white, 0, 0.27, 0, Math.PI / 2);
      k.add(turned([[0.001, -0.52], [0.1, -0.52], [0.115, -0.48], [0.17, 0.12], [0.2, 0.17], [0.001, 0.17]], 32), ink).add(rbox(0.05, 0.12, 0.04, 0.018), lamp, 0, -0.06, 0.15);
    }),
    step1: make((k) => k.add(new THREE.BoxGeometry(1, 1, 1), clay("#ffd24a", { emissive: "#ffc53d", emissiveIntensity: 0.3 }))),
    step2: make((k) => k.add(new THREE.BoxGeometry(1, 1, 1), clay("#2b5fc6", { emissive: "#2458c9", emissiveIntensity: 0.4 }))),
    step3: make((k) => k.add(new THREE.BoxGeometry(1, 1, 1), clay("#ffffff", { emissive: "#ffffff", emissiveIntensity: 0.25 }))),
  } as Record<string, THREE.Group>;
}

const FLAG = [[2, 0], [3, 0], [4, 0], [1, 1], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2]];
/** x in widths, y in screens, size in px, depth: how fast it passes when the page moves */
const CLOUDS = [[0.74, 0.3, 210, 0.16], [-0.01, 0.74, 120, 0.1], [0.63, 0.95, 130, 0.12], [0.97, 1.2, 260, 0.2], [0.68, 1.5, 180, 0.14]];

function buildAir() {
  const gold = clay("#ffc736", { emissive: "#ff9d1f", emissiveIntensity: 0.32, roughness: 0.6 }), core = clay("#ffdf7a", { emissive: "#ffb52e", emissiveIntensity: 0.4, roughness: 0.5 });
  const pale = clay("#fff0c4", { emissive: "#ffe6a6", emissiveIntensity: 0.85 }), fluff = clay("#ffffff", { roughness: 1, emissive: "#ffffff", emissiveIntensity: 0.34 });
  const sun = new Kit().add(slab(starShape(0.47), 0.14, 0.045), gold).add(new THREE.SphereGeometry(0.29, 40, 28).scale(1, 1, 0.62), core, 0, 0, 0.05).build(false);
  const c = new THREE.Shape();
  c.absarc(0, 0, 0.5, 0.62, Math.PI * 2 - 0.62, false);
  c.absarc(0.17, 0, 0.36, Math.PI * 2 - 0.93, 0.93, true);
  const moon = new Kit().add(slab(c, 0.1, 0.03), pale);
  const small = slab(starShape(0.062, 0.45), 0.03, 0.008);
  for (const [x, y] of FLAG) moon.add(small, pale, 0.62 + x * 0.3, 0.3 - y * 0.3, 0);
  const cloud = new Kit();
  // a flat base and three soft heads
  cloud.add(new THREE.CapsuleGeometry(0.125, 0.72, 12, 32), fluff, 0, -0.08, 0, 0, 0, Math.PI / 2);
  for (const [x, y, r] of [[-0.2, 0.02, 0.17], [0.06, 0.08, 0.235], [0.29, 0.0, 0.145]]) cloud.add(new THREE.SphereGeometry(r, 40, 28), fluff, x, y, 0);
  const one = cloud.build(false);
  return { sun, moon: moon.build(false), clouds: CLOUDS.map(() => one.clone()), fluff };
}

/* ---------- the stage ---------- */

export function createDayScene(canvas: HTMLCanvasElement) {
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  gl.setClearColor(0, 0);
  gl.autoClear = false;
  gl.toneMapping = THREE.NoToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.shadowMap.autoUpdate = false;

  const stage = () => {
    const s = new THREE.Scene(), hemi = new THREE.HemisphereLight(), key = new THREE.DirectionalLight();
    s.add(hemi, key, key.target);
    return { s, hemi, key };
  };
  const town = stage(), air = stage();
  const { city, damas, lamp } = buildCity();
  town.s.add(city, damas);
  Object.assign(town.key.shadow.camera, { left: -34, right: 34, top: 20, bottom: -8, near: 1, far: 120 });
  town.key.castShadow = true;
  town.key.shadow.mapSize.set(2048, 1024);
  town.key.shadow.radius = 5;
  town.key.shadow.normalBias = 0.05;

  const { sun, moon, clouds, fluff } = buildAir();
  const props = buildProps();
  air.s.add(sun, moon, ...clouds, ...Object.values(props));

  const townCam = new THREE.PerspectiveCamera(30, 1, 1, 300), airCam = new THREE.PerspectiveCamera(24, 1, 10, 8000);
  const tan = (fov: number) => Math.tan((fov * Math.PI) / 360);
  let size = "", ratio = 0, castAt = -1, slow = 0, count = 0, lastT = 0, cap = 1.75;
  const edge = V(0, 0, 0), night = new THREE.Color("#4a4796"), day = new THREE.Color("#ffffff"), evening = new THREE.Color("#ffd9c4");
  // the pointer and the camera follow softly
  let mx = 0, my = 0;

  function render(f: Frame) {
    // a weak graphics card gets fewer pixels rather than fewer frames
    const dt = f.time - lastT;
    lastT = f.time;
    if (dt > 0 && dt < 0.2 && ++count > 40) {
      slow += (dt - slow) * 0.05;
      if (slow > 0.026 && cap > 0.8) (cap = Math.max(0.8, cap - 0.35)), (count = 0), (slow = 0);
    }
    const want = Math.min(window.devicePixelRatio || 1, cap);
    if (size !== `${f.w}x${f.h}` || ratio !== want) {
      size = `${f.w}x${f.h}`;
      ratio = want;
      gl.setPixelRatio(want);
      gl.setSize(f.w, f.h, false);
    }
    const { w, h } = f, phone = w < 768, hour = f.hour;
    const ease = 1 - Math.exp(-clamp(dt, 0, 0.1) * 3);
    mx += (f.px - mx) * ease;
    my += (f.py - my) * ease;

    // the dark theme is the same city after dark
    const L = lightAt(f.dark ? Math.max(hour, 19.6) : hour);
    const p = clamp((hour - 7) / 12);
    for (const t of [town, air]) {
      t.key.color.copy(L.sun);
      t.key.intensity = L.power;
      t.hemi.color.copy(L.sky);
      t.hemi.groundColor.copy(L.low);
      t.hemi.intensity = L.fill;
    }
    const late = f.dark ? 1 : ss((hour - 17.8) / 1.3);
    lamp.emissiveIntensity = late * 1.5;
    gl.clear();

    /* the air */
    const D = h / (2 * tan(airCam.fov));
    airCam.aspect = w / h;
    airCam.position.set(0, 0, D);
    airCam.near = D * 0.3;
    airCam.far = D * 3;
    airCam.updateProjectionMatrix();
    air.key.position.set(0.5 - p * 0.4, 0.75, 1.35);

    const set = 1 - ss((hour - 18.3) / 0.6);
    sun.visible = set > 0.01;
    if (sun.visible) {
      const s = (phone ? 92 : clamp(w * 0.15, 150, 230)) * (0.6 + 0.4 * set);
      sun.scale.setScalar(s);
      sun.position.set(w * (0.7 + Math.sin(Math.PI * p) * 0.2 + p * 0.06) - w / 2 - mx * 14, h / 2 - h * (0.84 - Math.sin(Math.PI * p) * 0.68) - (1 - set) * h * 0.4 + my * 10, -260);
      sun.rotation.set(-0.12 - my * 0.18, Math.sin(f.time * 0.35) * 0.3 + mx * 0.3, -hour * 0.42 - f.time * 0.05);
    }
    const up = ss((hour - 18.8) / 1.1);
    moon.visible = up > 0.01;
    if (moon.visible) {
      const s = phone ? 58 : 96;
      moon.scale.setScalar(s);
      moon.position.set(w / 2 - (phone ? 124 : 250) - mx * 10, h / 2 - (phone ? 160 : 170) - (1 - up) * h * 0.7 + ss((hour - 19.9) / 0.6) * h * 0.4 + my * 8, -200);
      moon.rotation.set(-0.08 - my * 0.12, Math.sin(f.time * 0.4) * 0.22 + mx * 0.25, 0);
    }
    fluff.emissive.copy(fluff.color).multiply(L.sky);
    if (f.dark || hour > 18.4) fluff.color.copy(evening).lerp(night, f.dark ? 1 : ss((hour - 18.4) / 0.7));
    else fluff.color.copy(day).lerp(evening, ss((hour - 16.6) / 1.4));
    clouds.forEach((c, i) => {
      const [x, y, s, z] = CLOUDS[i];
      const span = h * 1.7, k = phone ? 0.55 : 1;
      const cy = ((((y * h - f.scroll * z) % span) + span) % span) - h * 0.25; // passes upwards and comes back from below
      c.scale.setScalar(s * k);
      c.position.set((x - 0.5) * w + Math.sin(f.time * 0.07 + i * 2) * w * 0.03 - mx * 60 * z * 4, h / 2 - cy + my * 8, -420 + z * 900);
      c.rotation.y = Math.sin(f.time * 0.2 + i) * 0.16 + mx * 0.14;
    });

    const seen = new Set<string>();
    for (const o of f.props) {
      const g = props[o.kind];
      if (!g) continue;
      seen.add(o.kind);
      if (o.kind.startsWith("step")) {
        // a podium step: its front face fills the box on the page, its top is seen from above
        const depth = o.w * 0.5;
        g.scale.set(o.w, o.h, depth);
        g.position.set(o.x - w / 2, h / 2 - o.y, -depth / 2);
        g.rotation.set(0, 0, 0);
      } else {
        g.scale.setScalar(Math.min(o.w, o.h));
        g.position.set(o.x - w / 2, h / 2 - o.y + Math.sin(f.time * 1.1 + o.x) * 3, 0);
        g.rotation.set(0.34 + o.turn * 0.5 - my * 0.16, -0.42 + o.turn * 0.95 + Math.sin(f.time * 0.5 + o.y * 0.002) * 0.12 + mx * 0.3, 0.05);
      }
    }
    for (const [k, g] of Object.entries(props)) g.visible = seen.has(k);
    gl.render(air.s, airCam);

    /* the city, only while some of it can be on the screen */
    if (f.ground === null) return;
    const units = clamp(w / 24.5, 18, 60), ppu = w / units; // how much of the street fits
    const G = f.ground;
    if (G < -40 || G - 15 * ppu > h) return;
    const far = h / ppu / (2 * tan(townCam.fov));
    townCam.aspect = w / h;
    const drift = (0.5 - G / h) * 2.2; // the camera moves past the houses as the page scrolls
    const aim = phone ? 1.4 : 1.5;
    townCam.position.set(aim + drift * 2.2 + mx * 3.4, 6.4 + drift * 1.6 - my * 1.3, far);
    townCam.near = Math.max(1, far - 30);
    townCam.far = far + 50;
    townCam.clearViewOffset();
    townCam.lookAt(aim, 2, -2);
    townCam.updateProjectionMatrix();
    townCam.updateMatrixWorld();
    edge.set(aim, 0, 7.6).project(townCam);
    // shift the picture so that the front edge of the plate lies on the ground line
    townCam.setViewOffset(w, h, 0, Math.round(((1 - edge.y) / 2) * h - G), w, h);
    damas.position.set(((f.time * 1.5) % 74) - 37, 0.04, 5.3);

    const a = Math.PI * (0.16 + p * 0.68);
    town.key.position.set(late > 0.99 ? -16 : Math.cos(a) * 34, late > 0.99 ? 30 : 12 + Math.sin(a) * 22, 26);
    if (Math.abs(hour - castAt) > 0.04 || count % 3 === 0) {
      castAt = hour;
      gl.shadowMap.needsUpdate = true;
    }
    gl.clearDepth();
    gl.render(town.s, townCam);
  }

  return {
    render,
    /** for measuring: draw calls, triangles, pixel ratio */
    info: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles, ratio }),
    dispose() {
      for (const t of [town, air])
        t.s.traverse((o) => {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
          (m.material as THREE.Material | undefined)?.dispose?.();
        });
      gl.dispose();
    },
  };
}
export type DayScene = ReturnType<typeof createDayScene>;
