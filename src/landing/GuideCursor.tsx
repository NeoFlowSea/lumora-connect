import { useEffect, useRef, useState } from "react";
import { useStill } from "../lib/motion";

/* A big cursor that travels down the page with the reader and points at what to read now
   (owner's idea, 26 Dec 2026). Any element with data-guide is a stop: "title" on every screen,
   "text" from tablets up, where there is room beside the text.

   The scroll position picks the stop nearest to the reading line; the cursor flies there on a spring,
   then marks it in one of three ways:
   - "loop":  draws a loop around the text by hand;
   - "frame": drags a selection frame over it, as in a design tool;
   - "arrow": only points, with a small nudge.
   It never takes clicks, never replaces the real mouse, and is hidden from screen readers.

   The marks live in an absolute layer, so they scroll with the text; the cursor lives in a fixed one. */

export const GUIDE_VARIANTS = ["loop", "frame", "arrow"] as const;
export type GuideVariant = (typeof GUIDE_VARIANTS)[number];

/** `end`: where the last line ends, from the left edge */
type Box = { x: number; y: number; w: number; h: number; end: number };
type Pt = { x: number; y: number };

const READING_LINE = 0.42; // share of the screen height where the eyes are
const HEADER = 72;
/** cursor and mark colours by the band they are over: [cursor, its outline, mark] */
const INK: Record<string, [string, string, string]> = {
  cobalt: ["var(--color-sun)", "#ffffff", "#ffffff"],
  orange: ["var(--color-cobalt)", "#ffffff", "#ffffff"],
  sun: ["var(--color-cobalt)", "#ffffff", "var(--color-cobalt)"],
  mint: ["var(--color-cobalt)", "#ffffff", "var(--color-cobalt)"],
  paper: ["var(--color-flame)", "var(--color-paper)", "var(--color-flame)"],
};

/** the box of the text itself, not of its block: a short heading in a wide column ends where the words end.
    Copies in the other languages (see Stable) are aria-hidden and do not count. */
function textBox(el: HTMLElement): Box | null {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity, end = 0;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent?.trim() || n.parentElement?.closest('[aria-hidden="true"]')) continue;
    range.selectNodeContents(n);
    for (const c of range.getClientRects()) {
      l = Math.min(l, c.left);
      t = Math.min(t, c.top);
      r = Math.max(r, c.right);
      if (c.bottom > b + 4) end = c.right;
      else if (c.bottom > b - 4) end = Math.max(end, c.right);
      b = Math.max(b, c.bottom);
    }
  }
  return r > l ? { x: l, y: t, w: r - l, h: b - t, end: end - l } : null;
}

/** a loop drawn by hand around a w × h box at 0,0: starts and ends at the lower right, a little past the
    start. `tight`: the text reaches the edge of a phone, so the loop keeps closer and ends under the text. */
function loopPath(w: number, h: number, pad: number, tight: boolean, seed = 1): Pt[] {
  const rx = w / 2 + (tight ? 6 : pad), ry = h / 2 + pad * 0.8;
  const N = 44, turn = Math.PI * 2 * 1.05, from = tight ? 1.2 : 0.32;
  // a squarer curve than an ellipse, so the corners of the text stay inside
  const pow = (v: number) => Math.sign(v) * Math.abs(v) ** 0.3;
  return Array.from({ length: N + 1 }, (_, i) => {
    const k = i / N;
    const a = from + turn * k;
    const wob = Math.sin(a * 2 + seed) * 2.2 + Math.sin(a * 3 + seed * 2) * 1.4;
    const out = k * (tight ? 3 : 7); // the end lands outside the start, like a pen
    return { x: w / 2 + pow(Math.cos(a)) * (rx + wob + out), y: h / 2 + pow(Math.sin(a)) * (ry + wob * 0.7 + out * 0.6) };
  });
}
const toD = (p: Pt[]) =>
  p.reduce((d, q, i) => {
    if (!i) return `M${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
    const a = p[i - 1], z = p[i - 2] ?? a, n = p[i + 1] ?? q;
    const c1 = { x: a.x + (q.x - z.x) / 6, y: a.y + (q.y - z.y) / 6 };
    const c2 = { x: q.x - (n.x - a.x) / 6, y: q.y - (n.y - a.y) / 6 };
    return `${d}C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
  }, "");

const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function GuideCursor({ variant }: { variant: GuideVariant }) {
  const still = useStill();
  const arrow = useRef<SVGSVGElement>(null);
  const layer = useRef<SVGSVGElement>(null);
  const pen = useRef<SVGPathElement>(null);
  const frame = useRef<SVGGElement>(null);
  const [tone, setTone] = useState("paper");

  useEffect(() => {
    const A = arrow.current!, L = layer.current!, P = pen.current!, F = frame.current!;
    const pos: Pt = { x: window.innerWidth + 80, y: window.innerHeight * 0.75 };
    const vel: Pt = { x: 0, y: 0 };
    let angle = -45, spin = 0;
    let stop: HTMLElement | null = null;
    let phase: "fly" | "mark" | "rest" = "fly";
    let markAt = 0, markFor = 0, restAt = 0;
    let shape: { w: number; h: number; len: number } | null = null;
    let raf = 0, last = 0, awake = 0, lastY = window.scrollY;

    const phone = () => window.innerWidth < 768;
    /** no room for the cursor to the right of the text */
    const tight = (b: Box) => window.innerWidth - b.x - b.w < (phone() ? 52 : 70);

    /** where the tip goes first, relative to the text box, and where it stays afterwards */
    const spots = (b: Box) => {
      const pad = phone() ? 8 : 16;
      if (variant === "loop") {
        const p = loopPath(b.w, b.h, pad, tight(b));
        return { from: p[0], to: p[p.length - 1], rest: -58 };
      }
      if (variant === "frame") return { from: { x: -pad, y: -pad }, to: { x: b.w + (tight(b) ? 8 : pad), y: b.h + pad }, rest: -40 };
      // beside the end of the last line, or under it when the line runs to the edge
      const under = window.innerWidth - b.x - b.end < (phone() ? 52 : 90);
      const s = under ? { x: b.end - 40, y: b.h + 4 } : { x: b.end + (phone() ? 6 : 18), y: b.h - Math.min(b.h * 0.3, 26) };
      return { from: s, to: s, rest: -66 };
    };

    const pick = () => {
      const vh = window.innerHeight, line = vh * READING_LINE;
      const all = document.querySelectorAll<HTMLElement>(phone() ? '[data-guide="title"]' : "[data-guide]");
      let best: HTMLElement | null = null, score = Infinity;
      for (const el of all) {
        const r = el.getBoundingClientRect();
        if (!r.height || r.bottom < HEADER || r.top > vh - 40) continue;
        // at the very top the first stop wins; elsewhere, the nearest to the reading line
        let s = Math.abs(r.top + r.height / 2 - line) + (window.scrollY < 40 ? r.top * 2 : 0);
        if (el === stop) s -= 50; // so it does not flicker between two neighbours
        if (s < score) (score = s), (best = el);
      }
      return best;
    };

    const clear = () => {
      L.style.opacity = "0";
      shape = null;
    };

    const wake = () => {
      awake = performance.now() + 2200;
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };

    const startMark = (b: Box, now: number) => {
      phase = "mark";
      markAt = now;
      markFor = variant === "arrow" ? 520 : clamp(420 + (b.w + b.h) * 0.75, 600, 1250);
      if (variant === "loop") {
        P.setAttribute("d", toD(loopPath(b.w, b.h, phone() ? 8 : 16, tight(b))));
        const len = P.getTotalLength();
        P.style.strokeDasharray = `${len}`;
        P.style.strokeDashoffset = `${len}`;
        shape = { w: b.w, h: b.h, len };
      } else shape = { w: b.w, h: b.h, len: 0 };
      if (variant !== "arrow") L.style.opacity = "1";
    };

    const setFrame = (x: number, y: number, w: number, h: number) => {
      const [r, ...dots] = Array.from(F.children) as SVGRectElement[];
      const put = (e: SVGRectElement, a: number, c: number) => (e.setAttribute("x", `${a - 5}`), e.setAttribute("y", `${c - 5}`));
      r.setAttribute("x", `${x}`);
      r.setAttribute("y", `${y}`);
      r.setAttribute("width", `${Math.max(0, w)}`);
      r.setAttribute("height", `${Math.max(0, h)}`);
      put(dots[0], x, y);
      put(dots[1], x + w, y);
      put(dots[2], x, y + h);
      put(dots[3], x + w, y + h);
    };

    const tick = (now: number) => {
      // slow frames are cut into short steps, so the flight takes the same time on a weak machine
      const gone = Math.min(0.25, (now - last) / 1000) || 0.016;
      const steps = Math.ceil(gone / 0.016), dt = gone / steps;
      last = now;
      const dy = window.scrollY - lastY;
      lastY = window.scrollY;

      const next = pick();
      if (next !== stop) {
        stop = next;
        phase = "fly";
        clear();
        setTone(stop?.closest<HTMLElement>("[data-tone]")?.dataset.tone ?? "paper");
        // a push to the side bends the flight into an arc
        vel.x += stop ? 380 : 0;
      }
      const b = stop && textBox(stop);
      const size = phone() ? 0.56 : 1;

      if (b && stop) {
        const s = spots(b);
        // the text changed under the mark (language, a wider window): draw it again
        if (shape && (Math.abs(shape.w - b.w) > 2 || Math.abs(shape.h - b.h) > 2)) {
          clear();
          phase = "fly";
        }
        L.style.transform = `translate(${b.x + window.scrollX}px, ${b.y + window.scrollY}px)`;

        let goal: Pt = { x: b.x + s.from.x, y: b.y + s.from.y };
        let want = variant === "frame" ? -45 : s.rest;

        if (phase === "mark") {
          const k = clamp((now - markAt) / markFor, 0, 1), e = easeInOut(k);
          if (variant === "loop" && shape) {
            const q = P.getPointAtLength(e * shape.len);
            P.style.strokeDashoffset = `${shape.len * (1 - e)}`;
            goal = { x: b.x + q.x, y: b.y + q.y };
          } else if (variant === "frame") {
            goal = { x: b.x + s.from.x + (s.to.x - s.from.x) * e, y: b.y + s.from.y + (s.to.y - s.from.y) * e };
            setFrame(s.from.x, s.from.y, goal.x - b.x - s.from.x, goal.y - b.y - s.from.y);
            goal.x = Math.min(goal.x, window.innerWidth - 40);
            want = s.rest;
          } else {
            const push = Math.sin(k * Math.PI * 2) ** 2 * 9;
            goal = { x: goal.x - push, y: goal.y - push * 0.4 };
          }
          pos.x = goal.x;
          pos.y = goal.y;
          vel.x = vel.y = 0;
          if (k === 1) (phase = "rest"), (restAt = now);
        } else if (phase === "rest") {
          pos.x = Math.min(b.x + s.to.x, window.innerWidth - 40);
          pos.y = b.y + s.to.y;
          want = s.rest;
        } else if (still) {
          pos.x = goal.x;
          pos.y = goal.y;
          startMark(b, now - 5000);
        } else {
          const K = 95, C = 15.5;
          // half of the page's movement carries the cursor, so it seems to ride along
          pos.y -= dy * 0.5;
          for (let i = 0; i < steps; i++) {
            vel.x += ((goal.x - pos.x) * K - vel.x * C) * dt;
            vel.y += ((goal.y - pos.y) * K - vel.y * C) * dt;
            pos.x += vel.x * dt;
            pos.y += vel.y * dt;
          }
          const d = Math.hypot(goal.x - pos.x, goal.y - pos.y), v = Math.hypot(vel.x, vel.y);
          if (d > 90 && v > 120) want = (Math.atan2(vel.y, vel.x) * 180) / Math.PI + 90; // nose first
          if (d < 7 && v < 160) startMark(b, now);
        }
        const turn = ((((want - angle) % 360) + 540) % 360) - 180;
        const aim = angle + turn;
        for (let i = 0; i < steps; i++) {
          spin += ((aim - angle) * 110 - spin * 17) * dt;
          angle += spin * dt;
        }
      } else {
        // nothing to point at here: wait at the edge
        for (let i = 0; i < steps; i++) {
          vel.x += ((window.innerWidth + 90 - pos.x) * 60 - vel.x * 14) * dt;
          pos.x += vel.x * dt;
        }
      }

      A.style.opacity = "1";
      A.style.transform = `translate(${pos.x.toFixed(2)}px, ${pos.y.toFixed(2)}px) rotate(${angle.toFixed(2)}deg) scale(${size})`;

      if (phase !== "rest" && b) awake = Math.max(awake, now + 400);
      raf = now < Math.max(awake, restAt + 900) && !document.hidden ? requestAnimationFrame(tick) : 0;
    };

    // the first flight waits until the intro has gone
    const first = window.setTimeout(wake, 500);
    const ro = new ResizeObserver(wake);
    ro.observe(document.body);
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("resize", wake);
    document.addEventListener("visibilitychange", wake);
    const lang = new MutationObserver(wake);
    lang.observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-theme"] });
    clear();
    return () => {
      clearTimeout(first);
      cancelAnimationFrame(raf);
      ro.disconnect();
      lang.disconnect();
      window.removeEventListener("scroll", wake);
      window.removeEventListener("resize", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [variant, still]);

  const [fill, edge, mark] = INK[tone] ?? INK.paper;
  return (
    <>
      <svg ref={layer} aria-hidden width="1" height="1" className="pointer-events-none absolute left-0 top-0 z-20 overflow-visible opacity-0 transition-opacity duration-200">
        <path ref={pen} fill="none" stroke={mark} strokeWidth={3} strokeLinecap="round" visibility={variant === "loop" ? "visible" : "hidden"} />
        <g ref={frame} visibility={variant === "frame" ? "visible" : "hidden"}>
          <rect fill="none" stroke={mark} strokeWidth={2} />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} width={10} height={10} fill="var(--color-paper)" stroke={mark} strokeWidth={2} />
          ))}
        </g>
      </svg>
      {/* the tip sits at 0,0 and points up; the script turns it */}
      <svg ref={arrow} aria-hidden width="1" height="1" className="pointer-events-none fixed left-0 top-0 z-30 overflow-visible opacity-0" style={{ transformOrigin: "0 0" }}>
        <path d="M0 0L25 47L8 41.5V68H-8V41.5L-25 47Z" fill={fill} stroke={edge} strokeWidth={9} strokeLinejoin="round" />
        <path d="M0 0L25 47L8 41.5V68H-8V41.5L-25 47Z" fill={fill} stroke={fill} strokeWidth={3} strokeLinejoin="round" />
      </svg>
    </>
  );
}

const KEY = "lumora-guide";
const isVariant = (v: string | null): v is GuideVariant => GUIDE_VARIANTS.includes(v as GuideVariant);

/** the chosen variant: ?guide=loop|frame|arrow in the address, then the last choice, then "loop" */
function firstVariant(): GuideVariant {
  const asked = new URLSearchParams(window.location.search).get("guide");
  if (isVariant(asked)) return asked;
  try {
    const kept = sessionStorage.getItem(KEY);
    if (isVariant(kept)) return kept;
  } catch {
    /* private mode */
  }
  return "loop";
}

/** the cursor, plus a switch between the variants on the development server only, until one is chosen */
export function Guide() {
  const [variant, setVariant] = useState(firstVariant);
  const choose = (v: GuideVariant) => {
    setVariant(v);
    try {
      sessionStorage.setItem(KEY, v);
    } catch {
      /* private mode */
    }
  };
  return (
    <>
      <GuideCursor key={variant} variant={variant} />
      {import.meta.env.DEV && (
        <div role="group" aria-label="Вариант курсора" className="on-paper fixed bottom-20 left-3 z-50 flex gap-1 rounded-lg border border-line bg-surface p-1 md:bottom-4 md:left-4">
          {([["loop", "Обводка"], ["frame", "Рамка"], ["arrow", "Стрелка"]] as const).map(([v, label]) => (
            <button key={v} type="button" onClick={() => choose(v)} aria-pressed={v === variant} className={`min-h-11 rounded-md px-3 text-[13px] font-semibold ${v === variant ? "bg-accent text-on-accent" : "text-mist hover:bg-tint"}`}>
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
