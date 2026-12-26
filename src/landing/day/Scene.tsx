import { useEffect, useRef, type RefObject } from "react";
import { useMode } from "../../theme/theme";
import { hour } from "./hour";
import type { DayScene, Prop } from "./scene3d";
import { onTick } from "./ticker";

/* Puts the 3D scene (scene3d.ts) behind a site page. three.js is a separate file that loads after the page;
   when it is ready `root` gets data-3d and the flat drawings (.flat-only) fade out. If the browser has no
   WebGL they simply stay.
   The page tells the scene where things stand: [data-ground] is a block whose lower edge the city stands on,
   [data-prop="piala"] is a box that the thing with this name fills. */
export function Scene({ root }: { root: RefObject<HTMLElement> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode] = useMode();
  const dark = useRef(mode === "dark");
  dark.current = mode === "dark";

  useEffect(() => {
    let scene: DayScene | null = null;
    let off = () => {};
    let gone = false;
    let px = 0, py = 0;
    let grounds: HTMLElement[] = [], boxes: HTMLElement[] = [], found = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      px = (e.clientX / window.innerWidth) * 2 - 1;
      py = (e.clientY / window.innerHeight) * 2 - 1;
    };

    const draw = (now: number) => {
      const el = root.current;
      if (!scene || !el || document.hidden) return;
      const w = document.documentElement.clientWidth, h = window.innerHeight;
      if (now - found > 700 || !grounds.length) {
        found = now;
        grounds = Array.from(el.querySelectorAll<HTMLElement>("[data-ground]"));
        boxes = Array.from(el.querySelectorAll<HTMLElement>("[data-prop]"));
      }
      let ground: number | null = null, best = Infinity;
      for (const g of grounds) {
        const y = g.getBoundingClientRect().bottom;
        if (y > -60 && y < h + 460 && Math.abs(y - h * 0.7) < best) (best = Math.abs(y - h * 0.7)), (ground = y);
      }
      const props: Prop[] = [];
      for (const b of boxes) {
        const r = b.getBoundingClientRect();
        if (r.bottom < -80 || r.top > h + 80 || !r.width) continue;
        const y = r.top + r.height / 2;
        props.push({ kind: b.dataset.prop!, x: r.left + r.width / 2, y, w: r.width, h: r.height, turn: 0.5 - y / h });
      }
      scene.render({ hour: hour.get(), dark: dark.current, w, h, scroll: window.scrollY, time: now / 1000, px, py, ground, props });
    };

    const load = async () => {
      try {
        const { createDayScene } = await import("./scene3d");
        if (gone || !canvas.current) return;
        scene = createDayScene(canvas.current);
        off = onTick(draw, 2);
        root.current?.setAttribute("data-3d", "");
        canvas.current.style.opacity = "1";
      } catch {
        // no WebGL here: the flat sky stays
      }
    };
    void load();
    const lost = (e: Event) => {
      e.preventDefault();
      off();
      scene = null;
      root.current?.removeAttribute("data-3d");
    };
    const el = canvas.current;
    el?.addEventListener("webglcontextlost", lost);
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      gone = true;
      off();
      el?.removeEventListener("webglcontextlost", lost);
      window.removeEventListener("pointermove", move);
      scene?.dispose();
    };
  }, [root]);

  return <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 z-[1] h-[100lvh] w-full opacity-0 transition-opacity duration-1000" />;
}
