import { useEffect, useRef, type RefObject } from "react";
import { useMode } from "../../theme/theme";
import { clamp, hour, nightAt, scene, smooth, tokens } from "./hour";

/* The sky behind a page: one flat colour that follows the clock, and far stars. The sun, clouds and moon here
   are flat stand-ins until the 3D scene is ready (Scene.tsx): a sun that is an eight-pointed star of
   Uzbek tilework and crosses the screen during the day, clouds, and at night the crescent with twelve
   stars, as on the flag. It also writes the day's colours on `root`, so all text and buttons follow. */

const FLAG_STARS = [[2, 0], [3, 0], [4, 0], [1, 1], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2]];
/** the other stars, scattered by a fixed rule so they never jump between visits */
const FAR_STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 61.8) % 100, y: (i * 37.3 + (i % 5) * 7) % 86, r: 1 + (i % 3) * 0.6 }));
const CLOUDS = [
  { top: 17, w: 210, from: 6, go: 24 },
  { top: 36, w: 140, from: 74, go: -30 },
  { top: 62, w: 250, from: 58, go: 34 },
];

export const star8 = (cx: number, cy: number, r: number, inner = 0.7654) =>
  `M${Array.from({ length: 16 }, (_, i) => {
    const q = i % 2 ? r * inner : r;
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    return `${(cx + q * Math.cos(a)).toFixed(2)} ${(cy + q * Math.sin(a)).toFixed(2)}`;
  }).join("L")}Z`;

export function Sky({ root }: { root: RefObject<HTMLElement> }) {
  const [mode] = useMode();
  const sun = useRef<HTMLDivElement>(null);
  const moon = useRef<HTMLDivElement>(null);
  const stars = useRef<HTMLDivElement>(null);
  const clouds = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dark = mode === "dark";
    let painted = -1; // the step of dusk the page is in now
    let places: HTMLElement[] = [];
    let found = 0;
    const put = (h: number) => {
      const el = root.current;
      if (!el) return;
      const dusk = Math.round(nightAt(h, dark) * 4) / 4;
      if (dusk !== painted) {
        painted = dusk;
        for (const [k, v] of Object.entries(tokens(dusk))) el.style.setProperty(k, v);
      }
      const now = performance.now();
      if (now - found > 1000 || !places.length) {
        found = now;
        places = Array.from(el.querySelectorAll<HTMLElement>("[data-scene]"));
      }
      const colours = Object.entries(scene(h, dark));
      for (const p of places) for (const [k, v] of colours) p.style.setProperty(k, v);
      const w = window.innerWidth, vh = window.innerHeight;
      const night = smooth((h - 18.6) / 1);
      // the sun: up behind the city at 7, highest at 13, down at 19. It keeps to the right third, off the text
      const p = (h - 7) / 12;
      const size = w < 768 ? 76 : 168;
      if (sun.current) {
        sun.current.style.transform = `translate(${(w * (0.7 + Math.sin(Math.PI * clamp(p)) * 0.2 + p * 0.06) - size / 2).toFixed(1)}px, ${(vh * (0.86 - Math.sin(Math.PI * clamp(p)) * 0.72)).toFixed(1)}px) rotate(${(h * 24).toFixed(1)}deg)`;
        sun.current.style.opacity = `${1 - smooth((h - 18.4) / 0.5)}`;
      }
      if (moon.current) {
        moon.current.style.transform = `translateY(${((1 - night) * vh * 0.5).toFixed(1)}px)`;
        // it steps back once the last headings reach it
        moon.current.style.opacity = `${night * (1 - 0.8 * smooth((h - 19.9) / 0.5))}`;
      }
      if (stars.current) stars.current.style.opacity = `${Math.max(night, dark ? 0.45 : 0)}`;
      if (clouds.current) {
        clouds.current.style.opacity = `${1 - nightAt(h, dark)}`;
        Array.from(clouds.current.children).forEach((c, i) => {
          (c as HTMLElement).style.transform = `translateX(${(((h - 8) / 12) * CLOUDS[i].go * w) / 100}px)`;
        });
      }
    };
    put(hour.get());
    const off = hour.on("change", put);
    const again = () => put(hour.get());
    window.addEventListener("resize", again);
    return () => {
      off();
      window.removeEventListener("resize", again);
    };
  }, [mode, root]);

  return (
    <div data-scene aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden" style={{ background: "var(--day-sky)" }}>
      <div ref={stars} className="absolute inset-0 opacity-0">
        {FAR_STARS.map((s, i) => (
          <span key={i} className="day-twinkle absolute rounded-full bg-white" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r * 2, height: s.r * 2, animationDelay: `${(i % 7) * 0.6}s` }} />
        ))}
      </div>
      <div ref={sun} className="flat-only absolute left-0 top-0 w-[76px] md:w-[168px]">
        <svg viewBox="0 0 100 100" className="block overflow-visible">
          <path d={star8(50, 50, 48)} fill="#ffd257" stroke="#ffd257" strokeWidth="4" strokeLinejoin="round" />
          <circle cx="50" cy="50" r="29" fill="#ffbd2e" />
        </svg>
      </div>
      <div ref={moon} className="flat-only absolute right-[5vw] top-[15vh] w-[110px] opacity-0 md:w-[190px]">
        <svg viewBox="0 0 190 90" className="block overflow-visible" fill="#fff3cf">
          <path d="M58 10A36 36 0 1 0 58 80A29 29 0 1 1 58 10Z" />
          {FLAG_STARS.map(([x, y], i) => (
            <path key={i} d={star8(86 + x * 22, 22 + y * 22, 5.4, 0.45)} />
          ))}
        </svg>
      </div>
      <div ref={clouds} className="flat-only">
        {CLOUDS.map((c, i) => (
          <svg key={i} viewBox="0 0 200 70" className="absolute overflow-visible" style={{ top: `${c.top}%`, left: `${c.from}%`, width: `clamp(${c.w * 0.5}px, ${c.w / 13}vw, ${c.w}px)` }}>
            <path d="M24 62a20 20 0 0 1 2-40 34 34 0 0 1 62-10 28 28 0 0 1 46 10 20 20 0 0 1 40 6 17 17 0 0 1 2 34Z" fill="#ffffff" fillOpacity=".72" />
          </svg>
        ))}
      </div>
    </div>
  );
}
