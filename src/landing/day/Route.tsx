import { useEffect, useRef } from "react";
import { clamp, clock, hour, parseHour, smooth } from "./hour";
import { onTick } from "./ticker";

/* The cursor's journey (owner, 26 Dec 2026: it must travel down the page together with the reader).
   One route is laid through the whole page, like a road on a map: a dotted line ahead, a solid one behind.
   The cursor stands on it, exactly at the height the reader has reached, and goes down as the page goes:
   it never waits and never jumps, because its place is a function of the scroll and nothing else.

   The road is made of points: [data-guide] is a heading, the road passes by the end of it; [data-way="0.2 0.5"]
   is a point inside a block, in shares of its width and height. data-time="11:30" sets the clock at a point,
   data-place="..." writes a name on the cursor instead of the clock. A thin frame around a heading fades in by
   itself while the cursor is near. Nothing here takes clicks, and screen readers do not see it. */

type Point = { x: number; y: number; time: number | null; place: string | null; box: { x: number; y: number; w: number; h: number; light: boolean } | null; stop: boolean };

/** the box of the visible words. Copies in other languages (Stable) are aria-hidden and do not count. */
function words(el: HTMLElement) {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent?.trim() || n.parentElement?.closest('[aria-hidden="true"]')) continue;
    range.selectNodeContents(n);
    for (const c of range.getClientRects()) (l = Math.min(l, c.left)), (t = Math.min(t, c.top)), (r = Math.max(r, c.right)), (b = Math.max(b, c.bottom));
  }
  return r > l ? { x: l, y: t, w: r - l, h: b - t } : null;
}

const NS = "http://www.w3.org/2000/svg";
const star = (r: number) =>
  `M${Array.from({ length: 16 }, (_, i) => {
    const q = i % 2 ? r * 0.7654 : r, a = (i * Math.PI) / 8;
    return `${(q * Math.sin(a)).toFixed(2)} ${(q * Math.cos(a)).toFixed(2)}`;
  }).join("L")}Z`;

export function Route({ from, to }: { from: number; to: number }) {
  const road = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const pointer = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const R = road.current!, D = done.current!, I = inner.current!, C = cursor.current!, P = pointer.current!, T = tag.current!;
    const svg = (cls: string) => {
      const s = document.createElementNS(NS, "svg");
      s.setAttribute("class", cls);
      return s;
    };
    const ahead = svg("route-ahead"), behind = svg("route-behind"), marks = svg("route-marks");
    R.prepend(ahead);
    I.append(behind);
    R.append(marks);
    let pts: Point[] = [], frames: { el: HTMLElement; on: number; i: number }[] = [], dots: SVGPathElement[] = [];
    let last = performance.now(), measured = 0, moved = 0, dirty = true, height = 0;
    let far = window.scrollY, speed = 0, prev = far, lean = 0, roll = 0, shown = "";

    /** where the road is at this height, and how it leans there */
    const at = (y: number) => {
      let i = 0;
      while (i < pts.length - 2 && y >= pts[i + 1].y) i++;
      const a = pts[i], b = pts[i + 1] ?? a, len = Math.max(1, b.y - a.y), u = clamp((y - a.y) / len);
      // straight down at every point, one smooth bend between two of them
      return { i, u, x: a.x + (b.x - a.x) * smooth(u), slope: ((b.x - a.x) * 6 * u * (1 - u)) / len };
    };

    const measure = () => {
      dirty = false;
      measured = performance.now();
      const top = window.scrollY, w = document.documentElement.clientWidth, phone = w < 768;
      height = document.documentElement.scrollHeight;
      const list: Point[] = [];
      document.querySelectorAll<HTMLElement>("main [data-guide], main [data-way]").forEach((el) => {
        const time = parseHour(el.dataset.time), place = el.dataset.place ?? null;
        if (el.dataset.way) {
          const r = el.getBoundingClientRect();
          el.dataset.way.split(",").forEach((p, n) => {
            const [x, y] = p.trim().split(/\s+/).map(Number);
            list.push({ x: r.left + (phone && x > 0.7 ? r.width - 20 : r.width * (phone ? 0.5 + (x - 0.5) * 0.8 : x)), y: r.top + top + r.height * y, time: n ? null : time, place, box: null, stop: false });
          });
          return;
        }
        const b = words(el);
        if (!b) return;
        // past the right side of the whole text, down to its last line
        const block = el.closest<HTMLElement>("[data-block]"), all = (block && words(block)) || b;
        const lane = Number(el.dataset.lane);
        const x = phone ? w - 20 : lane ? w * lane : Math.min(Math.max(b.x + b.w, all.x + all.w) + 52, w - 56);
        list.push({ x, y: b.y + top + b.h / 2, time, place, box: { ...b, y: b.y + top, light: !!el.closest("[data-view], [data-night]") }, stop: true });
        if (all.y + all.h > b.y + b.h + 30) list.push({ x, y: all.y + all.h + top, time: null, place: null, box: null, stop: false });
      });
      list.sort((a, b) => a.y - b.y);
      // two points at one height would make the road run sideways: keep the first
      pts = list.filter((p, i) => !i || p.y - list[i - 1].y > 24);
      if (!pts.length) return;
      // the clock between the known hours goes evenly
      const known = pts.map((p, i) => (p.time === null ? -1 : i)).filter((i) => i >= 0);
      pts.forEach((p, i) => {
        if (p.time !== null) return;
        const a = known.filter((k) => k < i).pop(), b = known.find((k) => k > i);
        const A = a === undefined ? { y: 0, t: from } : { y: pts[a].y, t: pts[a].time! }, B = b === undefined ? { y: height, t: to } : { y: pts[b].y, t: pts[b].time! };
        p.time = A.t + (B.t - A.t) * clamp((p.y - A.y) / Math.max(1, B.y - A.y));
      });
      let d = "";
      pts.forEach((p, i) => {
        if (!i) return void (d = `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
        const a = pts[i - 1], k = (p.y - a.y) / 3;
        // the same bend as smooth(u): a cubic with vertical ends a third of the way in
        d += `C${a.x.toFixed(1)} ${(a.y + k).toFixed(1)} ${p.x.toFixed(1)} ${(p.y - k).toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      });
      for (const s of [ahead, behind, marks]) (s.setAttribute("width", `${w}`), s.setAttribute("height", `${height}`));
      ahead.innerHTML = `<path class="route-case" d="${d}"/><path class="route-line" d="${d}"/>`;
      behind.innerHTML = `<path class="route-case" d="${d}"/><path class="route-line" d="${d}"/>`;
      marks.innerHTML = pts.map((p) => `<path class="route-star" transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})" d="${star(p.stop ? 9 : 0.01)}" style="${p.stop ? "" : "display:none"}"/>`).join("");
      dots = Array.from(marks.querySelectorAll("path"));
      R.style.height = `${height}px`;
      frames.forEach((f) => f.el.remove());
      const old = new Map(frames.map((f) => [f.i, f.on]));
      frames = pts.flatMap((p, i) => {
        if (!p.box) return [];
        const el = document.createElement("div"), pad = phone ? 8 : 16;
        el.className = p.box.light ? "day-frame !text-white/70" : "day-frame";
        const left = Math.max(5, p.box.x - pad), right = Math.min(w - 5, p.box.x + p.box.w + pad);
        Object.assign(el.style, { left: `${left}px`, top: `${p.box.y - pad * 0.7}px`, width: `${right - left}px`, height: `${p.box.h + pad * 1.4}px`, opacity: `${old.get(i) ?? 0}` });
        R.append(el);
        return [{ el, i, on: old.get(i) ?? 0 }];
      });
    };

    const tick = (now: number) => {
      const dt = clamp((now - last) / 1000, 0, 0.1);
      last = now;
      const scroll = window.scrollY, vh = window.innerHeight;
      if (Math.abs(scroll - prev) > 1) moved = now;
      if (dirty || (now - moved < 1600 && now - measured > 500)) measure();
      if (pts.length < 2) return;
      speed += ((dt ? (scroll - prev) / dt : 0) - speed) * (1 - Math.exp(-dt * 5));
      prev = scroll;
      far += (scroll - far) * (1 - Math.exp(-dt * 16)); // the page itself is already smooth
      if (Math.abs(scroll - far) < 0.2) far = scroll;
      // at the top of the page it stands on the first point, at the bottom on the last, in between in the middle
      // of the screen; every bit of scroll moves it along the road
      const max = Math.max(1, height - vh);
      const first = pts[0].y, end = pts[pts.length - 1].y;
      const from0 = clamp(first, 120, vh * 0.8), to1 = clamp(end - max, 140, vh * 0.82);
      const mid = vh * 0.5;
      const leave = smooth(far / (vh * 1.4)), arrive = smooth(1 - (max - far) / (vh * 1.4));
      const seat = clamp(far + from0 + (mid - from0) * leave + (to1 - mid) * arrive, first, end);
      const g = at(seat);
      const soft = 1 - Math.exp(-dt * 8);
      // the nose follows the road; going back up it turns round
      const nose = (-Math.atan(g.slope) * 180) / Math.PI;
      lean += (nose - lean) * soft;
      roll += ((speed < -120 ? 180 : 0) - roll) * (1 - Math.exp(-dt * 5));
      C.style.transform = `translate3d(${g.x.toFixed(2)}px, ${seat.toFixed(2)}px, 0)`;
      P.style.transform = `rotate(${(lean + roll).toFixed(2)}deg)`;
      T.style.transform = `translate(${g.x > document.documentElement.clientWidth - 150 ? "calc(-100% - 34px)" : "30px"}, -50%)`;
      // the road behind is the same drawing seen through a window that ends at the cursor
      D.style.transform = `translate3d(0, ${(seat - height).toFixed(2)}px, 0)`;
      I.style.transform = `translate3d(0, ${(height - seat).toFixed(2)}px, 0)`;
      C.style.opacity = "1";

      const a = pts[g.i], b = pts[g.i + 1];
      const h = a.time! + ((b?.time ?? a.time!) - a.time!) * smooth(g.u);
      if (Math.abs(h - hour.get()) > 0.002) hour.set(h);
      const near = g.u < 0.5 ? a : b;
      const text = near.place ?? clock(h);
      if (text !== shown) T.textContent = shown = text;
      // a phone has no room for the clock beside the text: there only the places are named
      T.style.opacity = document.documentElement.clientWidth < 768 && !near.place ? "0" : "1";
      dots.forEach((d, i) => d.classList.toggle("on", pts[i].y <= seat + 4));
      const k = 1 - Math.exp(-dt * 5);
      for (const f of frames) {
        const b2 = pts[f.i].box!, away = Math.max(0, Math.abs(seat - (b2.y + b2.h / 2)) - b2.h / 2);
        const want = smooth(1 - (away - 20) / 110);
        if (f.on === want) continue;
        f.on += (want - f.on) * k;
        if (Math.abs(want - f.on) < 0.004) f.on = want;
        f.el.style.opacity = f.on.toFixed(3);
      }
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
      frames.forEach((f) => f.el.remove());
      for (const s of [ahead, behind, marks]) s.remove();
    };
  }, [from, to]);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-20 overflow-hidden">
      <div ref={road} className="relative">
        <div ref={done} className="absolute inset-0 overflow-hidden">
          <div ref={inner} className="absolute inset-0" />
        </div>
      </div>
      <div ref={cursor} className="absolute left-0 top-0 opacity-0">
        {/* the tip is at 0,0 and looks down */}
        <div ref={pointer} className="route-pointer absolute left-0 top-0">
          <svg viewBox="-30 -66 60 70" className="absolute bottom-[-4px] left-[-25px] w-[50px] max-w-none overflow-visible md:bottom-[-5px] md:left-[-32px] md:w-[64px]">
            <path d="M0 0L-22 -42L-7.5 -37.5V-61H7.5V-37.5L22 -42Z" fill="#ffffff" stroke="#ffffff" strokeWidth="9" strokeLinejoin="round" />
            <path d="M0 0L-22 -42L-7.5 -37.5V-61H7.5V-37.5L22 -42Z" fill="var(--color-ink-solid)" stroke="var(--color-ink-solid)" strokeWidth="3" strokeLinejoin="round" />
          </svg>
        </div>
        <span ref={tag} className="absolute left-0 top-0 whitespace-nowrap rounded-md border border-[#14163f]/20 bg-white px-2.5 py-1 text-[14px] font-semibold tabular-nums leading-tight text-[var(--color-ink-solid)] transition-opacity duration-300 md:text-[15px]" />
      </div>
    </div>
  );
}
