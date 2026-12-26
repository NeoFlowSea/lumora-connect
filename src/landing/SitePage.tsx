import { useEffect, useRef, type ReactNode } from "react";
import Lenis from "lenis";
import { Nav } from "./Nav";
import { Footer } from "./Footer";
import { SiteTabs } from "./SiteTabs";
import { openApp } from "../pages/PublicFrame";
import { scrollToId, setLenis } from "./parts";
import { Guide } from "./day/Guide";
import { Sky } from "./day/Sky";
import { MOTION_ALWAYS } from "../lib/motion";

/* Frame of the site pages: the sky and its clock, header, smooth scroll on desktop, the guide cursor,
   footer and the bottom tab bar on phones. `hours` is the part of the day the page takes, from its top
   to its bottom; stops with data-time set the clock in between.
   `to` is the section to open at ("#/?to=about"), or a plain anchor ("#faq"). */
export function SitePage({ to, hours = [9, 15], children }: { to?: string; hours?: [number, number]; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // smooth scroll only on desktop with a fine pointer; phones keep native scrolling
    const desktop = window.matchMedia("(pointer: fine) and (min-width: 768px)").matches;
    const reduced = !MOTION_ALWAYS && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let lenis: Lenis | null = null;
    if (desktop && !reduced) {
      lenis = new Lenis({ lerp: 0.09 });
      setLenis(lenis);
      const loop = (time: number) => {
        lenis?.raf(time);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      setLenis(null);
      lenis?.destroy();
    };
  }, []);

  // open at the requested section, or at the top. Sections above it fill in from the API a moment
  // later and push it down, so the jump repeats twice while the page settles.
  useEffect(() => {
    const hash = window.location.hash;
    const id = to ?? (hash.length > 1 && !hash.startsWith("#/") ? hash.slice(1) : "");
    if (!id) {
      window.scrollTo({ top: 0 });
      return;
    }
    scrollToId(id, false);
    const timers = [150, 500].map((ms) => window.setTimeout(() => scrollToId(id, false), ms));
    return () => timers.forEach(window.clearTimeout);
  }, [to]);

  return (
    <div ref={root} className="relative text-ink">
      <Sky root={root} />
      <Guide from={hours[0]} to={hours[1]} />
      <Nav onOpenApp={() => openApp()} />
      <div className="relative z-10 min-h-[100svh]">
        <main>{children}</main>
        <Footer />
      </div>
      <SiteTabs />
    </div>
  );
}
