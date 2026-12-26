import { useEffect, useRef } from "react";
import { clamp, clock, hour, parseHour, smooth } from "./hour";

/* The cursor that travels down the page together with the reader (owner, 26 Dec 2026), carrying the time.

   Elements with data-guide are its stops, data-time="11:30" sets the clock there. The place of the cursor
   is a continuous function of the scroll: near a stop it stays by the text, between two stops it glides
   along a soft curve from one to the other. So it moves exactly when the reader moves, and never jumps.
   A frame around a stop fades in by itself as the cursor comes near and fades out as it leaves; the cursor
   does not draw it. Nothing here takes clicks, and screen readers do not see it. */

type Stop = { x: number; y: number; w: number; h: number; end: number; at: number; time: number | null; night: boolean };

const LINE = 0.44; // where on the screen people read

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
  const pointer = useRef<SVGSVGElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const C = cursor.current!, P = pointer.current!, T = tag.current!, L = layer.current!, F = front.current!;
    let stops: Stop[] = [];
    let frames: { el: HTMLElement; on: number }[] = [];
    let raf = 0, last = performance.now(), measured = 0, moved = 0, dirty = true;
    let glide = window.scrollY; // the scroll, smoothed: drives the way between the stops
    let x = NaN, y = NaN, lean = 0, shown = "";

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
        list.push({ ...b, y: b.y + top, at: clamp(b.y + top + b.h / 2 - vh * LINE, 0, max), time: parseHour(el.dataset.time), night: !!el.closest("[data-night]") });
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

    /** the tip of the cursor by a stop, on the screen: outside the frame, on its right, by the last line, so the
        cursor and its clock never lie on the text under the heading */
    const rest = (s: Stop, w: number, phone: boolean) => ({
      x: Math.min(s.x + s.w + (phone ? 12 : 22), w - (phone ? 94 : 92)),
      y: s.y + (phone && s.x + s.w + 106 > w ? s.h + 8 : Math.max(-6, s.h - (phone ? 46 : 54))) - window.scrollY,
    });

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = clamp((now - last) / 1000, 0, 0.1);
      last = now;
      const scroll = window.scrollY;
      if (Math.abs(scroll - glide) > 1) moved = now;
      // blocks still rising into place shift the words, so measuring goes on for a moment after the scroll
      if (dirty || (now - moved < 1500 && now - measured > 350)) measure();
      if (!stops.length) return;
      glide += (scroll - glide) * (1 - Math.exp(-dt * 7));
      if (Math.abs(scroll - glide) < 0.2) glide = scroll;

      const w = document.documentElement.clientWidth, vh = window.innerHeight, phone = w < 768;
      let i = 0;
      while (i < stops.length - 1 && glide >= stops[i + 1].at) i++;
      const a = stops[i], b = stops[i + 1];
      const u = b ? clamp((glide - a.at) / Math.max(1, b.at - a.at)) : 0;
      const e = smooth((u - 0.08) / 0.84); // it rests for a moment at each end

      const A = rest(a, w, phone), B = b ? rest(b, w, phone) : A;
      // a soft bow to the side, so the way is a curve and stays off the text
      const bow = Math.sin(Math.PI * e) * Math.min(phone ? 26 : 120, b ? (b.at - a.at) * 0.2 : 0, Math.max(0, w - 100 - Math.max(A.x, B.x)));
      const gx = A.x + (B.x - A.x) * e + bow;
      const way = A.y + (B.y - A.y) * e;
      const roof = w < 1024 ? 128 : 92; // under the header
      const gy = clamp(way, roof, vh - (phone ? 150 : 84)) + Math.sin(now / 900) * 2.5;
      if (Number.isNaN(x)) (x = w + 60), (y = gy);
      const f = 1 - Math.exp(-dt * 7);
      const px = x;
      x += (gx - x) * f;
      y += (gy - y) * f;
      // it leans a little into the turn, like something carried by the wind
      lean += (clamp((x - px) / Math.max(dt, 0.008) / 40, -14, 14) - lean) * (1 - Math.exp(-dt * 7));
      C.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
      // past the last stop the text has left the screen: the cursor goes to sleep
      C.style.opacity = `${smooth((way - roof + 150) / 110)}`;
      P.style.transform = `rotate(${lean.toFixed(2)}deg)`;

      const h = a.time! + ((b?.time ?? a.time!) - a.time!) * (b ? smooth(u) : 0);
      if (Math.abs(h - hour.get()) > 0.002) hour.set(h);
      const c = clock(h);
      if (c !== shown) T.textContent = shown = c;

      const k = 1 - Math.exp(-dt * 8);
      frames.forEach((fr, j) => {
        const near = j === i ? 1 - e : j === i + 1 ? e : 0;
        const want = smooth((near - 0.45) / 0.5);
        if (Math.abs(want - fr.on) < 0.002 && (want === 0 || want === 1) && fr.on === want) return;
        fr.on += (want - fr.on) * k;
        if (Math.abs(want - fr.on) < 0.004) fr.on = want;
        fr.el.style.opacity = fr.on.toFixed(3);
        fr.el.style.transform = `scale(${(1.035 - fr.on * 0.035).toFixed(4)})`;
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
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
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
      <div ref={cursor} aria-hidden className="pointer-events-none fixed left-0 top-0 z-30 opacity-0">
        <svg ref={pointer} viewBox="0 0 40 44" className="block w-[30px] overflow-visible md:w-[40px]" style={{ transformOrigin: "2px 2px" }}>
          <path d="M3 3L35 16.5Q38 18 34.8 19.4L21 24.4Q19.6 25 19 26.4L13.8 39.6Q12.4 42.6 11.2 39.4L3 3Z" fill="var(--color-accent)" stroke="var(--color-surface)" strokeWidth="3" strokeLinejoin="round" />
        </svg>
        <span ref={tag} className="absolute left-[31px] top-[9px] rounded-md md:rounded-tl-none bg-accent px-2 py-0.5 text-[13px] font-semibold tabular-nums leading-[1.5] text-on-accent md:left-[27px] md:top-[34px] md:text-[14px]" />
      </div>
    </>
  );
}
