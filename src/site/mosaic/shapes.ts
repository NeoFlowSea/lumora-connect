import { UZ_REGIONS, UZ_VIEWBOX } from "../../content/uzMap";

/* What the tiles can be laid into. Every shape is a list of places inside the box of its element, in pixels
   from the top left corner; the engine moves the tiles from one list to the next as the page scrolls. */

export type Slot = {
  x: number;
  y: number;
  z: number;
  /** distance between two stars, px */
  s: number;
  rz: number;
  /** colour names from COLORS in engine.ts */
  field: string;
  paint: string;
  /** centre and size of the piece of photo on the back */
  pic: [number, number, number, number];
  /** 0: set in the wall, 1: floats free next to it */
  loose: number;
  /** region of the map, hour of the dial: read by the engine to recolour the tile */
  tag: number;
};
export type Layout = { stars: Slot[]; crosses: Slot[]; pitch: number };
export type Shape = "wall" | "dial" | "map" | "podium" | "frieze";

const rnd = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const wave = (x: number, y: number) => Math.sin(x * 1.7 + y * 0.9) * 0.5 + Math.sin(x * 0.6 - y * 1.9 + 2) * 0.5;

/** the colours of the wall repeat like on a real one: a big diamond of blue, white and turquoise */
function wallStar(i: number, j: number): [string, string] {
  const k = (((i + j) % 4) + 4) % 4, l = (((i - j) % 4) + 4) % 4;
  if (k === 0 && l === 0) return ["saffron", "deep"];
  if (k === 2 && l === 2) return ["white", "lapis"];
  if (k % 2 === 0) return ["lapis", "white"];
  return k === 1 ? ["white", "lapis"] : ["lapis", "white"];
}
function wallCross(i: number, j: number): [string, string] {
  return ((i + j) % 2 + 2) % 2 ? ["feruza", "white"] : ["deep", "feruza"];
}

const base = { z: 0, rz: 0, loose: 0, tag: -1, pic: [0.5, 0.5, 0, 0] as Slot["pic"] };

export function layWall(w: number, h: number, o: { pitch: number; erode: string; max: number }): Layout {
  const pitch = Math.max(o.pitch, Math.sqrt((w * h) / o.max));
  const nx = Math.ceil(w / pitch) + 1, ny = Math.ceil(h / pitch) + 1;
  // the photo on the backs covers the whole wall
  const A = 1.5, cw = Math.max(w, h * A), ch = cw / A;
  const pic = (x: number, y: number): Slot["pic"] => [0.5 + (x - w / 2) / cw, 0.5 - (y - h / 2) / ch, pitch / cw, pitch / ch];
  const stars: Slot[] = [], crosses: Slot[] = [];
  const put = (list: Slot[], i: number, j: number, half: number, c: [string, string]) => {
    let x = (i + half) * pitch, y = (j + half) * pitch;
    // the edge of the unfinished side: solid, then a few tiles on their way, then bare plaster
    const u = x / pitch, v = y / pitch;
    let d = 9;
    if (o.erode.includes("left")) d = Math.min(d, u - 1.5 + wave(u, v) * 0.9 - Math.max(0, 2.2 - v) * 0.3);
    if (o.erode.includes("top")) d = Math.min(d, v - 1.1 + wave(v, u) * 0.75);
    if (o.erode.includes("bottom")) d = Math.min(d, (h / pitch - v) - 1.1 + wave(v + 3, u) * 0.75);
    const r = rnd(i + half * 7, j - half * 5);
    const loose = smooth(0.75, -0.7, d);
    if (d < -1.5 || (d < -0.1 && r > 0.5 + d * 0.25)) return;
    const a = loose * loose;
    x += (rnd(j, i) - 0.75) * pitch * 0.9 * a;
    y += (rnd(i + 9, j) - 0.5) * pitch * 0.8 * a;
    list.push({ ...base, x, y, z: a * pitch * (0.35 + r * 1.1), s: pitch * (1 - 0.12 * a), rz: (r - 0.5) * 1.5 * a, field: c[0], paint: c[1], pic: pic((i + half) * pitch, (j + half) * pitch), loose: a });
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    put(stars, i, j, 0, wallStar(i, j));
    put(crosses, i, j, 0.5, wallCross(i, j));
  }
  return { stars, crosses, pitch };
}

/** a band of tiles across the page */
export function layFrieze(w: number, h: number, pitch: number): Layout {
  const rows = Math.max(1, Math.round(h / pitch)), nx = Math.ceil(w / pitch) + 1, off = (w - (nx - 1) * pitch) / 2;
  const stars: Slot[] = [], crosses: Slot[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < nx; i++) {
    const c = wallStar(i, j), k = wallCross(i, j);
    stars.push({ ...base, x: off + i * pitch, y: (j + 0.5) * pitch, s: pitch, field: c[0], paint: c[1] });
    if (j < rows - 1) crosses.push({ ...base, x: off + (i + 0.5) * pitch, y: (j + 1) * pitch, s: pitch, field: k[0], paint: k[1] });
  }
  return { stars, crosses, pitch };
}

/** five hours of a round as a ring: one star is ten minutes */
export const DIAL = 30;
export function layDial(w: number, h: number): Layout {
  const pitch = Math.min(w, h) / (DIAL / Math.PI + 1.05), r = (pitch * DIAL) / (2 * Math.PI);
  const stars: Slot[] = [], crosses: Slot[] = [];
  for (let i = 0; i < DIAL; i++) {
    const a = ((i + 0.5) / DIAL) * Math.PI * 2 - Math.PI / 2, b = (i / DIAL) * Math.PI * 2 - Math.PI / 2, r2 = r - pitch * 0.62;
    stars.push({ ...base, x: w / 2 + Math.cos(a) * r, y: h / 2 + Math.sin(a) * r, s: pitch * 0.99, rz: -a, field: "mute", paint: "lapis", tag: i });
    crosses.push({ ...base, x: w / 2 + Math.cos(b) * r2, y: h / 2 + Math.sin(b) * r2, s: pitch * 0.66, rz: -b + Math.PI / 4, field: "mute", paint: "white", tag: i });
  }
  return { stars, crosses, pitch };
}

let paths: Path2D[] | null = null;
/** the country, one tile about 40 km across; `tag` is the index in UZ_REGIONS */
export function layMap(w: number, h: number, max: number): Layout {
  const [, , vw, vh] = UZ_VIEWBOX.split(" ").map(Number);
  const k = Math.min(w / vw, h / vh), ox = (w - vw * k) / 2, oy = (h - vh * k) / 2;
  paths ??= UZ_REGIONS.map((r) => new Path2D(r.d));
  const ctx = document.createElement("canvas").getContext("2d")!;
  const region = (x: number, y: number) => {
    const X = (x - ox) / k, Y = (y - oy) / k;
    return paths!.findIndex((p) => ctx.isPointInPath(p, X, Y));
  };
  for (let pitch = Math.max(12, w / 44); ; pitch *= 1.04) {
    const stars: Slot[] = [], crosses: Slot[] = [], seen = new Set<number>();
    for (let j = 0; j * pitch < h; j++) for (let i = 0; i * pitch < w; i++) {
      const x = (i + 0.5) * pitch, y = (j + 0.5) * pitch, a = region(x, y), b = region(x + pitch / 2, y + pitch / 2);
      if (a >= 0) { stars.push({ ...base, x, y, s: pitch, field: "mute", paint: "white", tag: a }); seen.add(a); }
      if (b >= 0) crosses.push({ ...base, x: x + pitch / 2, y: y + pitch / 2, s: pitch, field: "mute", paint: "white", tag: b });
    }
    if (stars.length > max || crosses.length > max) continue;
    // a region smaller than a tile (the city of Tashkent) takes the star nearest to it
    UZ_REGIONS.forEach((r, n) => {
      if (seen.has(n)) return;
      const X = r.cx * k + ox, Y = r.cy * k + oy;
      const near = stars.reduce((m, q) => (Math.hypot(q.x - X, q.y - Y) < Math.hypot(m.x - X, m.y - Y) ? q : m));
      near.tag = n;
    });
    return { stars, crosses, pitch };
  }
}

/** three columns for the winners: second, first, third. Heights are shared with the page (PODIUM) */
export const PODIUM = [4 / 6, 1, 3 / 6];
export function layPodium(w: number, h: number, max: number): Layout {
  const across = 3, gap = 0.9, pitch = Math.max(w / (across * 3 + gap * 2), Math.sqrt((w * h * 0.71) / max));
  const colors: [string, string, string, string][] = [["feruza", "white", "deep", "feruza"], ["saffron", "deep", "lapis", "white"], ["lapis", "white", "feruza", "white"]];
  const stars: Slot[] = [], crosses: Slot[] = [];
  const x0 = (w - (across * 3 + gap * 2) * pitch) / 2;
  PODIUM.forEach((q, c) => {
    const rows = Math.max(1, Math.round((h * q) / pitch)), left = x0 + c * (across + gap) * pitch, [f, p, f2, p2] = colors[c];
    for (let j = 0; j < rows; j++) for (let i = 0; i < across; i++) {
      const x = left + (i + 0.5) * pitch, y = h - (j + 0.5) * pitch;
      stars.push({ ...base, x, y, s: pitch, field: f, paint: p, tag: c });
      if (i < across - 1 && j < rows - 1) crosses.push({ ...base, x: x + pitch / 2, y: y - pitch / 2, s: pitch, field: f2, paint: p2, tag: c });
    }
  });
  return { stars, crosses, pitch };
}
