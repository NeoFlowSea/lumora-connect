import { useEffect, useRef } from "react";
import { clamp, clock, hour, parseHour, smooth } from "./hour";
import { onTick } from "./ticker";

/* The cursor that travels down the page together with the reader (owner, 26 Dec 2026). It looks down, the way
   the page goes, and carries the time; when the reader turns back up, it turns round.

   Elements with data-guide are its stops, data-time="11:30" sets the clock there. The place of the cursor is a
   continuous function of the scroll: at a stop it hangs over the heading and points at it, between two stops it
   goes down past the right side of the text to the next one. While the page moves it runs a little ahead.
   A thin frame around a stop fades in by itself as the cursor comes near; the cursor does not draw it.
   Nothing here takes clicks, and screen readers do not see it. */

type Stop = { x: number; y: number; w: number; h: number; end: number; at: number; time: number | null; night: boolean };

/** where on the screen a heading is when the cursor is at it: lower and lower down the page */
const line = (done: number) => 0.34 + clamp(done) * 0.2;

/** the box of the visible words. Copies in other languages (Stable) are aria-hidden and do not count. */
function words(el: HTMLElement) {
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
  return r > l ? { x: l, y: t, w: r - l, h: b - t, end } : null;
}

export function Guide({ from, to }: { from: number; to: number }) {
  const cursor = useRef<HTMLDivElement>(null);
  const pointer = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const C = cursor.current!, P = pointer.current!, T = tag.current!, L = layer.current!, F = front.current!;
    let stops: Stop[] = [];
    let frames: { el: HTMLElement; on: number }[] = [];
    let last = performance.now(), measured = 0, moved = 0, dirty = true;
    let glide = window.scrollY; // the scroll, smoothed: drives the way between the stops
    let x = NaN, y = NaN, lean = 0, pitch = 0, turn = 0, speed = 0, back = 0, prev = window.scrollY, shown = "";

    const measure = () => {
      dirty = false;
      measured = performance.now();
      const top = window.scrollY, vh = window.innerHeight;
      const max = Math.max(1, document.documentElement.scrollHeight - vh);
      const phone = window.innerWidth < 768;
      const list: Stop[] = [];
      document.querySelectorAll<HTMLElement>("[data-guide]").forEach((el) => {
        const b = words(el);
        if (!b) return;
        list.push({ ...b, y: b.y + top, at: clamp(b.y + top - vh * line((b.y + top) / (max + vh)), 0, max), time: parseHour(el.dataset.time), night: !!el.closest("[data-night]") });
      });
      list.sort((a, b) => a.y - b.y);
      // stops side by side, or squeezed at the very end, are spread out, so each gets its turn without a rush
      for (let i = list.length - 2; i >= 0; i--) {
        const apart = Math.abs(list[i].y - list[i + 1].y) < 60 ? 320 : 110;
        list[i].at = Math.min(list[i].at, list[i + 1].at - apart);
      }
      // the clock at stops without a time of their own: evenly along the scroll between the known ones
      if (list.length) {
        const known = [{ at: 0, time: list[0].time ?? from }, ...list.filter((s) => s.time !== null).map((s) => ({ at: s.at, time: s.time! })), { at: max, time: Math.max(to, list[list.length - 1].time ?? to) }];
        for (const s of list)
          if (s.time === null) {
            const j = Math.max(0, known.findIndex((k) => k.at >= s.at) - 1);
            const a = known[j], b = known[j + 1] ?? a;
            s.time = b.at > a.at ? a.time + ((b.time - a.time) * (s.at - a.at)) / (b.at - a.at) : a.time;
          }
      }
      stops = list;
      const pad = phone ? 8 : 16;
      while (frames.length < list.length) {
        const el = document.createElement("div");
        frames.push({ el, on: 0 });
      }
      while (frames.length > list.length) frames.pop()!.el.remove();
      list.forEach((s, i) => {
        const fr = frames[i].el;
        fr.className = s.night ? "day-frame day-frame-night" : "day-frame";
        // under the words on the open sky; over an opaque night panel, where it is only an outline
        const home = s.night ? F : L;
        if (fr.parentElement !== home) home.append(fr);
        const left = Math.max(6, s.x - pad), right = Math.min(document.documentElement.clientWidth - 6, s.x + s.w + pad);
        Object.assign(frames[i].el.style, { left: `${left}px`, top: `${s.y - pad * 0.75}px`, width: `${right - left}px`, height: `${s.h + pad * 1.5}px` });
      });
    };

    /** the tip of the cursor over a stop, on the screen: above the end of the heading's first lines */
    const rest = (s: Stop, w: number, phone: boolean) => ({
      x: Math.min(s.x + s.w - (phone ? 18 : 34), w - (phone ? 66 : 90)),
      y: s.y - (phone ? 12 : 18) - window.scrollY,
    });

    const tick = (now: number) => {
      const dt = clamp((now - last) / 1000, 0, 0.1);
      last = now;
      const scroll = window.scrollY;
      if (Math.abs(scroll - glide) > 1) moved = now;
      // blocks still rising into place shift the words, so measuring goes on for a moment after the scroll
      if (dirty || (now - moved < 1500 && now - measured > 350)) measure();
      if (!stops.length) return;
      glide += (scroll - glide) * (1 - Math.exp(-dt * 6));
      // the speed of the page, px per second, smoothed
      speed += ((dt ? (scroll - prev) / dt : 0) - speed) * (1 - Math.exp(-dt * 5));
      prev = scroll;
      if (Math.abs(scroll - glide) < 0.2) glide = scroll;

      const w = document.documentElement.clientWidth, vh = window.innerHeight, phone = w < 768;
      let i = 0;
      while (i < stops.length - 1 && glide >= stops[i + 1].at) i++;
      const a = stops[i], b = stops[i + 1];
      const u = b ? clamp((glide - a.at) / Math.max(1, b.at - a.at)) : 0;
      const e = smooth((u - 0.08) / 0.84); // it rests for a moment at each end

      const A = rest(a, w, phone), B = b ? rest(b, w, phone) : A;
      // out to the right of the text and back in, so it never crosses a paragraph where there is room
      const out = smooth(Math.min(u, 1 - u) / 0.24);
      const side = Math.min(w - (phone ? 58 : 100), Math.max(A.x, B.x) + (phone ? 40 : 170));
      const gx = (A.x + (B.x - A.x) * e) * (1 - out) + side * out;
      const way = A.y + (B.y - A.y) * smooth((u - 0.16) / 0.68);
      const ahead = clamp(speed * 0.05, -70, 110);
      const roof = w < 1024 ? 150 : 118; // under the header, with room for the whole cursor
      const gy = clamp(way + ahead, roof, vh - (phone ? 96 : 40)) + Math.sin(now / 1000) * 3;
      if (Number.isNaN(x)) (x = gx), (y = -60);
      const f = 1 - Math.exp(-dt * 5.5);
      const px = x, py = y;
      x += (gx - x) * f;
      y += (gy - y) * f;
      const vx = (x - px) / Math.max(dt, 0.008), vy = (y - py) / Math.max(dt, 0.008);
      const soft = 1 - Math.exp(-dt * 5);
      // it swings into the turns and dips its nose with the speed, like a paper plane
      lean += (clamp(-vx / 16, -26, 26) - lean) * soft;
      pitch += (clamp(vy / 9 + speed / 40, -38, 38) - pitch) * soft;
      // it looks down; on the way back up it turns round, and faces down again once the page rests
      if (speed < -140) back = now;
      turn += ((now - back < 420 ? 180 : 0) - turn) * (1 - Math.exp(-dt * 4.5));
      C.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      // past the last stop the text has left the screen: the cursor goes to sleep
      C.style.opacity = `${smooth((way - roof + 170) / 110)}`;
      P.style.transform = `rotateZ(${(lean + turn).toFixed(2)}deg) rotateX(${(-pitch).toFixed(2)}deg) rotateY(${(Math.sin(now / 1400) * 24 + lean * 1.1).toFixed(2)}deg)`;

      const h = a.time! + ((b?.time ?? a.time!) - a.time!) * (b ? smooth(u) : 0);
      if (Math.abs(h - hour.get()) > 0.002) hour.set(h);
      const c = clock(h);
      if (c !== shown) T.textContent = shown = c;

      const k = 1 - Math.exp(-dt * 4.5);
      frames.forEach((fr, j) => {
        const near = j === i ? 1 - e : j === i + 1 ? e : 0;
        const want = smooth((near - 0.45) / 0.5);
        if (Math.abs(want - fr.on) < 0.002 && (want === 0 || want === 1) && fr.on === want) return;
        fr.on += (want - fr.on) * k;
        if (Math.abs(want - fr.on) < 0.004) fr.on = want;
        fr.el.style.opacity = fr.on.toFixed(3);
        fr.el.style.transform = `scale(${(1.02 - fr.on * 0.02).toFixed(4)})`;
      });
    };

    hour.set(from);
    const stale = () => (dirty = true);
    const ro = new ResizeObserver(stale);
    ro.observe(document.body);
    const lang = new MutationObserver(stale);
    lang.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    window.addEventListener("resize", stale);
    document.fonts?.ready.then(stale);
    const off = onTick(tick, 1);
    return () => {
      off();
      ro.disconnect();
      lang.disconnect();
      window.removeEventListener("resize", stale);
      frames.forEach((fr) => fr.el.remove());
      frames = [];
    };
  }, [from, to]);

  return (
    <>
      <div ref={layer} aria-hidden className="pointer-events-none absolute left-0 top-0 z-[5]" />
      <div ref={front} aria-hidden className="pointer-events-none absolute left-0 top-0 z-20" />
      <div ref={cursor} aria-hidden className="pointer-events-none fixed left-0 top-0 z-30 opacity-0" style={{ perspective: 420 }}>
        {/* the tip is at 0,0; the body is above it. A stack of slices gives it real thickness */}
        <div ref={pointer} className="absolute h-0 w-0" style={{ transformStyle: "preserve-3d", transformOrigin: "0 -22px" }}>
          {SLICES.map((z, i) => (
            <svg key={i} viewBox="-24 -50 48 52" className="absolute bottom-0 left-0 w-[36px] max-w-none overflow-visible md:w-[48px]" style={{ transform: `translate(-50%, 0) translateZ(${z}px)` }}>
              <path d={ARROW} fill={i === SLICES.length - 1 ? "var(--color-accent)" : "var(--color-accent-side)"} stroke={i === SLICES.length - 1 ? "var(--color-accent)" : "var(--color-accent-side)"} strokeWidth="5" strokeLinejoin="round" />
              {/* the folded half in the light */}
              {i === SLICES.length - 1 && <path d="M0 0L-17 -41L0 -33Z" fill="#ffffff" fillOpacity=".28" />}
            </svg>
          ))}
        </div>
        <span ref={tag} className="absolute bottom-[18px] left-[20px] rounded-md bg-surface px-2 py-0.5 text-[13px] font-semibold tabular-nums leading-[1.5] text-ink md:bottom-[24px] md:left-[27px] md:text-[14px]" />
      </div>
    </>
  );
}

/** a dart that looks down */
const ARROW = "M0 0L-17 -41L0 -33L17 -41Z";
const SLICES = [-5, -4, -3, -2, -1, 0, 1, 2, 3];
