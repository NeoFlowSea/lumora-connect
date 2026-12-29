import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { UZ, type UzView } from "../../content/uzPhotos";
import { useLang } from "../../i18n";
import { useMode } from "../../theme/theme";
import type { View as Rect, Views } from "./photo3d";
import { lamp, onTick } from "./ticker";

/* A window onto a real place. The photo is drawn with depth by one canvas behind the page (Stage); until it is
   ready, and without WebGL, the plain picture shows. `spot` is a point the companion shows,
   in shares of the size, `side` where it stands. */
export function View({ name, spot, side, className = "", scrim = "", id, children }: { name: UzView; spot?: string; side?: "left" | "right"; className?: string; scrim?: string; id?: string; children?: ReactNode }) {
  const { t } = useLang();
  const place = t(`home.day.place.${name}`);
  return (
    <section id={id} data-view={name} className={`relative overflow-hidden text-white ${className}`}>
      <img src={UZ[name].photo} alt={place} loading={name === "registan" ? "eager" : "lazy"} decoding="async" className="view-still absolute inset-0 h-full w-full object-cover" style={{ objectPosition: UZ[name].focus.map((v) => `${v * 100}%`).join(" ") }} />
      {scrim && <div aria-hidden className={`absolute inset-0 ${scrim}`} />}
      {spot && <div aria-hidden data-spot={spot} data-side={side} data-say={t("home.guide.place", { place })} className="absolute inset-0" />}
      {children}
    </section>
  );
}

/** the canvas behind the whole page that draws all windows */
export function Stage({ root }: { root: RefObject<HTMLElement> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode] = useMode();
  const dark = useRef(0);
  dark.current = mode === "dark" ? 1 : 0;

  useEffect(() => {
    let views: Views | null = null;
    let off = () => {};
    let gone = false;
    let boxes: HTMLElement[] = [], found = 0;
    const at: [number, number] = [0, 0];
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      at[0] = (e.clientX / window.innerWidth) * 2 - 1;
      at[1] = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const draw = (now: number) => {
      const el = root.current;
      if (!views || !el || document.hidden) return;
      if (now - found > 700) {
        found = now;
        boxes = Array.from(el.querySelectorAll<HTMLElement>("[data-view]"));
      }
      const w = document.documentElement.clientWidth, h = window.innerHeight, list: Rect[] = [];
      for (const b of boxes) {
        const r = b.getBoundingClientRect();
        if (r.bottom < -h || r.top > h * 2) continue;
        // a little taller than the window: the opaque pages above and below cover the edge
        list.push({ name: b.dataset.view!, x: r.left, y: r.top - 40, w: r.width, h: r.height + 80, way: Math.min(1, Math.max(0, (h - r.top) / (h + r.height))) });
      }
      const live = views.render(list, w, h, now / 1000, at, dark.current * 0.6, lamp);
      for (const b of boxes) if (live.includes(b.dataset.view!)) b.setAttribute("data-live", "");
    };
    const drop = () => {
      off();
      views = null;
      boxes.forEach((b) => b.removeAttribute("data-live"));
    };
    void import("./photo3d").then(({ createViews }) => {
      if (gone || !canvas.current) return;
      try {
        views = createViews(canvas.current, UZ);
        off = onTick(draw, 2);
      } catch {
        // no WebGL 2: the plain pictures stay
      }
    });
    const el = canvas.current;
    el?.addEventListener("webglcontextlost", drop);
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      gone = true;
      drop();
      el?.removeEventListener("webglcontextlost", drop);
      window.removeEventListener("pointermove", move);
    };
  }, [root]);

  return <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 z-0 h-full w-full" />;
}
