import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import Lenis from "lenis";
import { useSession } from "../api/hooks";
import { LangSwitch } from "../components/LangSwitch";
import { LogoTile } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";
import { btn } from "../components/ui";
import { lumora, photo } from "../content/lumora";
import { useLang } from "../i18n";
import { MOTION_ALWAYS } from "../lib/motion";
import { go, useRoute } from "../lib/router";
import { openApp } from "../lib/openApp";
import { mosaic, type Mosaic } from "./mosaic/state";

/* Frame of the public pages: the header, the canvas with the tiles behind the text, smooth scroll, the footer.
   A page only marks where the tiles go: data-mosaic="wall|dial|map|podium|frieze" (src/site/mosaic). */

export const wrap = "mx-auto w-full max-w-[1240px] px-5 md:px-8";

let lenis: Lenis | null = null;
let live: Mosaic | null = null;
const each = new Set<() => void>();
/** run before every frame while a site page is open */
export function useFrame(fn: () => void) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => {
    const run = () => f.current();
    each.add(run);
    return () => void each.delete(run);
  }, []);
}
export const turnWall = (x?: number, y?: number) => live?.flip(x, y);

export function scrollToId(id: string, smooth = true) {
  const el = document.getElementById(id);
  if (!el) return;
  const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 104);
  if (lenis) lenis.scrollTo(top, smooth ? { duration: 1.2 } : { immediate: true });
  else window.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
}

export function Tiles({ root }: { root: React.RefObject<HTMLElement> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let off = false, raf = 0, m: Mosaic | null = null, seen: MutationObserver | null = null;
    mosaic.photos = [photo("school21-group")];
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      lenis?.raf(now);
      each.forEach((f) => f());
      m?.frame(now);
    };
    raf = requestAnimationFrame(loop);
    // the 3D part is its own file and comes after the text
    import("./mosaic/engine")
      .then(async ({ createMosaic }) => {
        if (off || !ref.current) return;
        const made = createMosaic(ref.current);
        await made.photo(0);
        if (off) return made.destroy();
        made.scan();
        m = live = made;
        root.current?.setAttribute("data-tiles", "on");
        seen = new MutationObserver(() => made.scan());
        if (root.current) seen.observe(root.current, { childList: true, subtree: true });
      })
      .catch(() => root.current?.setAttribute("data-tiles", "off")); // no WebGL: the still pictures stay
    return () => {
      off = true;
      cancelAnimationFrame(raf);
      seen?.disconnect();
      m?.destroy();
      if (live === m) live = null;
    };
  }, [root]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-0 h-full w-full" />;
}

export function SitePage({ to, children }: { to?: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const calm = !MOTION_ALWAYS && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!calm && window.matchMedia("(pointer: fine) and (min-width: 768px)").matches) lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95 });
    return () => {
      lenis?.destroy();
      lenis = null;
    };
  }, []);
  useEffect(() => {
    if (!to) {
      window.scrollTo({ top: 0 });
      return;
    }
    // the lists above the section fill in a moment later, so the jump repeats
    const ids = [0, 200, 700].map((ms) => window.setTimeout(() => scrollToId(to, false), ms));
    return () => ids.forEach(window.clearTimeout);
  }, [to]);
  return (
    <div ref={root} className="relative text-ink">
      <Tiles root={root} />
      <Header />
      <main className="relative z-10">{children}</main>
      <Footer />
    </div>
  );
}

export function Header() {
  const { t } = useLang();
  const user = useSession();
  const page = useRoute().path[0] ?? "";
  const links: [string, string, string][] = [
    ["competitions", "#/competitions", "site.nav.rounds"],
    ["about", "#/about", "site.nav.about"],
    ["partners", "#/partners", "site.nav.partners"],
    ["contacts", "#/contacts", "site.nav.contacts"],
  ];
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-line bg-paper">
      <div className="mx-auto grid max-w-[1240px] grid-cols-[auto_1fr] items-center gap-x-3 px-3 lg:h-[68px] lg:grid-cols-[auto_1fr_auto] lg:gap-x-6 lg:px-8">
        <a href="#/" aria-label={t("site.home")} className="flex min-h-13 items-center gap-2.5 font-display text-[21px] font-bold tracking-[-0.02em]">
          <LogoTile size={32} />
          <span className="hidden min-[350px]:inline">Lumora</span>
        </a>
        <nav aria-label={t("site.nav.label")} className="col-span-2 row-start-2 -mx-1 flex justify-between border-t border-line lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:mx-0 lg:justify-start lg:gap-1 lg:border-0">
          {links.map(([k, href, label]) => {
            const on = page === k;
            return (
              <a key={k} href={href} aria-current={on ? "page" : undefined} className={`relative inline-flex min-h-11 items-center whitespace-nowrap px-1.5 sm:px-2 text-[14px] font-medium transition-colors min-[400px]:text-[15px] sm:text-[16px] lg:px-3.5 ${on ? "text-ink" : "text-mist hover:text-ink"}`}>
                {t(label)}
                {on && <span aria-hidden className="absolute inset-x-2 bottom-0 h-[3px] bg-lamp lg:inset-x-3.5 lg:-bottom-3" />}
              </a>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1 lg:col-start-3 lg:gap-1.5">
          <ThemeToggle />
          <LangSwitch compact />
          {!user && (
            <button onClick={() => openApp()} className="hidden min-h-11 whitespace-nowrap px-3 text-[15px] font-medium text-ink hover:text-accent sm:block">
              {t("common.nav.signIn")}
            </button>
          )}
          <button onClick={() => openApp()} className={`${btn.primary} !min-h-10 whitespace-nowrap !px-3.5 !py-1.5 !text-[14px] sm:hidden`}>
            {t(user ? "common.nav.openApp" : "common.nav.signIn")}
          </button>
          <button onClick={() => (user ? openApp() : go("#/register"))} className={`${btn.primary} !hidden sm:!inline-flex !min-h-10 whitespace-nowrap !px-3.5 !py-1.5 !text-[14px] lg:!min-h-11 lg:!px-4 lg:!text-[15px]`}>
            {t(user ? "common.nav.openApp" : "common.nav.signUp")}
          </button>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  const { t } = useLang();
  const col = "grid content-start gap-0.5 text-[15px]", a = "inline-flex min-h-11 w-fit items-center text-white/80 hover:text-white md:min-h-8";
  const out = { target: "_blank", rel: "noopener noreferrer" };
  return (
    <footer className="relative z-10 bg-night text-white">
      <div className={`${wrap} grid grid-cols-2 gap-8 py-12 sm:grid-cols-[1.6fr_1fr_1fr] md:py-14`}>
        <div className="col-span-2 sm:col-span-1">
          <p className="font-display text-[26px] font-bold tracking-[-0.02em]">Lumora</p>
          <p className="mt-2 max-w-[34ch] text-[15px] text-white/80">{t("site.foot.text")}</p>
        </div>
        <nav className={col} aria-label={t("site.nav.label")}>
          <a className={a} href="#/competitions">{t("site.nav.rounds")}</a>
          <a className={a} href="#/about">{t("site.nav.about")}</a>
          <a className={a} href="#/partners">{t("site.nav.partners")}</a>
          <a className={a} href="#/contacts">{t("site.nav.contacts")}</a>
        </nav>
        <div className={col}>
          <a className={a} href={lumora.links.telegram} {...out}>Telegram</a>
          <a className={a} href={lumora.links.instagram} {...out}>Instagram</a>
          <a className={a} href={lumora.links.linkedin} {...out}>LinkedIn</a>
          <a className={a} href="#/privacy">{t("site.foot.privacy")}</a>
          <a className={a} href="#/terms">{t("site.foot.terms")}</a>
        </div>
        <p className="text-[13px] col-span-2 text-white/65 sm:col-span-3">© 2026 Lumora. {t("site.foot.map")}</p>
      </div>
    </footer>
  );
}

export function onAnchor(e: MouseEvent, id: string) {
  e.preventDefault();
  scrollToId(id);
}

/** an <img> of a real hackathon that is always the same shape */
export function Shot({ name, className = "", eager }: { name: string; className?: string; eager?: boolean }) {
  return <img src={photo(name, 800)} srcSet={`${photo(name, 800)} 800w, ${photo(name, 1600)} 1600w`} sizes="(min-width: 768px) 50vw, 100vw" alt={lumora.photos[name] ?? ""} loading={eager ? "eager" : "lazy"} decoding="async" className={`block w-full bg-cloud object-cover ${className}`} />;
}

