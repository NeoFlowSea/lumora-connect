import { motionValue } from "framer-motion";

/* The clock of the site pages: scrolling a page moves it, and the cursor carries the time (Route.tsx).
   `hour` is 0-24, fractions are minutes. */
export const hour = motionValue(8);

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (v: number) => {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
};

/** "11:30"; rounded to 5 minutes, so the cursor's clock does not flicker */
export function clock(h: number): string {
  const m = Math.round((h * 60) / 5) * 5;
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
export const parseHour = (s?: string) => {
  const m = s?.match(/^(\d+):(\d+)$/);
  return m ? +m[1] + +m[2] / 60 : null;
};
