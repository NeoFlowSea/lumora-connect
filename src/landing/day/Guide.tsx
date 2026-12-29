import { useEffect, useRef, useState } from "react";
import { useLang } from "../../i18n";
import { createCompanion, type Companion, type Look } from "./companion";
import { frame, lamp, onTick } from "./ticker";

const KEY = "lumora-guide";
const isLook = (v: string | null): v is Look => v === "fairy" || v === "cursor";

/** ?guide=fairy|cursor in the address, then the last choice, then the fairy */
function firstLook(): Look {
  const asked = new URLSearchParams(window.location.search).get("guide");
  if (isLook(asked)) return asked;
  try {
    const kept = localStorage.getItem(KEY);
    if (isLook(kept)) return kept;
  } catch {
    /* private mode */
  }
  return "fairy";
}

/** the companion (companion.ts) on a site page. The switch between its two looks shows on the development
    server only, until the owner has chosen one. */
export function Guide() {
  const { t } = useLang();
  const canvas = useRef<HTMLCanvasElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const pal = useRef<Companion | null>(null);
  const [look, setLook] = useState(firstLook);
  const say = useRef(t);
  say.current = t;

  useEffect(() => {
    let off = () => {};
    try {
      const base = import.meta.env.BASE_URL;
      const p = createCompanion({
        canvas: canvas.current!,
        bubble: bubble.current!,
        layer: layer.current!,
        fairy: `${base}guide/fairy.webp`,
        relief: `${base}guide/fairy-n.webp`,
        wing: `${base}guide/wing.webp`,
        look: firstLook(),
        pokes: () => [1, 2, 3].map((n) => say.current(`home.guide.poke${n}`)),
        roof: () => (window.innerWidth < 1024 ? 122 : 84),
      });
      pal.current = p;
      if (import.meta.env.DEV) Object.assign(window, { pal: p, frame }); // for checks
      off = onTick((now) => (p.tick(now), void Object.assign(lamp, p.lamp())), 1);
    } catch {
      // no WebGL 2: the page is complete without a companion
    }
    return () => {
      off();
      lamp.on = 0;
      pal.current?.dispose();
      pal.current = null;
    };
  }, []);

  const choose = (v: Look) => {
    setLook(v);
    pal.current?.setLook(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* private mode */
    }
  };

  return (
    <>
      <div ref={layer} aria-hidden className="pointer-events-none absolute left-0 top-0 z-20" />
      <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 z-30 h-full w-full" />
      <div ref={bubble} aria-hidden className="guide-bubble pointer-events-none fixed left-0 top-0 z-30" />
      {import.meta.env.DEV && (
        <div role="group" aria-label={t("home.guide.pick")} className="fixed bottom-20 left-3 z-50 flex md:left-1/2 md:-translate-x-1/2 gap-1 rounded-xl border border-line bg-surface p-1 text-ink md:bottom-4">
          {(["fairy", "cursor"] as const).map((v) => (
            <button key={v} type="button" onClick={() => choose(v)} aria-pressed={v === look} className={`min-h-11 rounded-lg px-4 text-[15px] font-semibold transition-colors ${v === look ? "bg-accent text-on-accent" : "text-mist hover:bg-tint"}`}>
              {t(`home.guide.${v}`)}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
