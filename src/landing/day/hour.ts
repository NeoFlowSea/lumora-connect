import { motionValue } from "framer-motion";

/* The site is one hackathon day (Dec 2026). Lumora means light, and a round is one day, so scrolling
   a page moves the clock: the sky goes from dawn to night, and the guide cursor carries the time.
   `hour` is the clock, 0-24, fractions are minutes. Guide.tsx sets it from the scroll, Sky.tsx paints it. */
export const hour = motionValue(8);

type RGB = [number, number, number];
const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const css = (c: RGB) => `rgb(${c.map(Math.round).join(" ")})`;
const mix = (a: RGB, b: RGB, k: number): RGB => a.map((v, i) => v + (b[i] - v) * k) as RGB;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (v: number) => {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
};

/** hour, sky, far city and hills, near city */
type Stop = [number, RGB, RGB, RGB];
const line = (h: number, a: string, b: string, c: string): Stop => [h, rgb(a), rgb(b), rgb(c)];
const LIGHT: Stop[] = [
  line(8, "#fbd3dc", "#eba8c1", "#8a63ab"),
  line(9.5, "#dfe6ff", "#b6c4f2", "#5674c4"),
  line(12, "#c3e2ff", "#93bff0", "#3463b8"),
  line(15, "#d3e8ff", "#a4c8f0", "#3f69b6"),
  // through white, so blue never turns into yellow by way of green
  line(16, "#f7efff", "#d9c6ec", "#7d68ad"),
  line(16.9, "#ffe09a", "#f8bb70", "#b65f63"),
  line(18.2, "#f9a081", "#de7280", "#7b437c"),
  line(19, "#54397f", "#44317a", "#2a215f"),
  line(20, "#1c1a55", "#2b2a75", "#12113d"),
  line(24, "#131138", "#232263", "#0d0c2e"),
];
/** dark mode: the same day through dark glass, always with light text */
const DARK: Stop[] = [
  line(8, "#2c2450", "#40336e", "#191436"),
  line(9.5, "#1c2553", "#2c3a78", "#111838"),
  line(12, "#17305f", "#274a86", "#0f2144"),
  line(15, "#1a2c5b", "#2b437e", "#101c40"),
  line(16.8, "#40304f", "#5c4660", "#251b38"),
  line(18.2, "#4b2a4f", "#6b3c60", "#2a1835"),
  line(19, "#2c2159", "#3f3178", "#1a133c"),
  line(20, "#17164a", "#28276b", "#0f0e33"),
  line(24, "#100f34", "#21205c", "#0b0a28"),
];

/** the text and button colours by day and by night; between them the page turns over quickly at dusk */
const TOKENS: Record<string, [string, string]> = {
  "--color-ink": ["#17174a", "#ffffff"],
  "--color-mist": ["#3b3f70", "#cfd2f5"],
  "--color-accent": ["#1e4fa3", "#ffc53d"],
  "--color-accent-deep": ["#173f84", "#ffd675"],
  "--color-accent-side": ["#123263", "#c98a14"],
  "--color-on-accent": ["#ffffff", "#17174a"],
  "--color-sky": ["#1e4fa3", "#ffd675"],
  "--color-surface": ["#ffffff", "#282769"],
  "--color-paper": ["#f4f7ff", "#1f1d5a"],
  "--color-cloud": ["#e3ebfb", "#302f78"],
  "--color-blue": ["#1e4fa3", "#3f49b0"],
  "--color-frame": ["#1e4fa3", "#ffc53d"],
  "--day-glass": ["#ffffff", "#5b51a8"],
};
/** see-through colours: [day, night], as rgb and alpha */
const VEILS: Record<string, [RGB, number, RGB, number]> = {
  "--color-line": [rgb("#17174a"), 0.18, rgb("#ffffff"), 0.22],
  "--color-tint": [rgb("#1e4fa3"), 0.08, rgb("#ffffff"), 0.1],
  "--color-tint-2": [rgb("#1e4fa3"), 0.16, rgb("#ffffff"), 0.18],
};

/** 0 by day, 1 by night */
export const nightAt = (h: number, dark: boolean) => (dark ? 1 : smooth((h - 18.5) / 0.35));

/** the scene at this hour: changes on every frame, so it goes only to the elements marked data-scene */
export function scene(h: number, dark: boolean): Record<string, string> {
  const list = dark ? DARK : LIGHT;
  let i = 0;
  while (i < list.length - 2 && h > list[i + 1][0]) i++;
  const a = list[i], b = list[i + 1];
  const k = clamp((h - a[0]) / (b[0] - a[0]));
  return {
    "--day-sky": css(mix(a[1], b[1], k)),
    "--day-far": css(mix(a[2], b[2], k)),
    "--day-near": css(mix(a[3], b[3], k)),
    "--day-lamp": `rgb(255 208 92 / ${smooth((h - 17.6) / 1.4).toFixed(3)})`,
  };
}

/** text and button colours for the whole page: the same all day and all night, four steps at dusk.
    `n` is nightAt() rounded to quarters, so the page is restyled only when it really changes. */
export function tokens(n: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, [d, m]] of Object.entries(TOKENS)) out[key] = css(mix(rgb(d), rgb(m), n));
  for (const [key, [d, da, m, ma]] of Object.entries(VEILS)) out[key] = `${css(mix(d, m, n)).slice(0, -1)} / ${(da + (ma - da) * n).toFixed(3)})`;
  return out;
}

/** "11:30"; rounded to 5 minutes, so the cursor's clock does not flicker */
export function clock(h: number): string {
  const m = Math.round((h * 60) / 5) * 5;
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
export const parseHour = (s?: string) => {
  const m = s?.match(/^(\d+):(\d+)$/);
  return m ? +m[1] + +m[2] / 60 : null;
};
