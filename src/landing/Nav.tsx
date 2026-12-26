import { motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { ThemeToggle } from "../components/ThemeToggle";
import { useLang } from "../i18n";
import { useSession } from "../api/hooks";
import { LogoTile } from "../components/Logo";
import { LangSwitch } from "../components/LangSwitch";
import { btn } from "../components/ui";
import { go, useRoute } from "../lib/router";
import { onAnchor } from "./parts";
import { Stable } from "../i18n/Stable";

/* Site header for the Lumora home, Lumora Connect and the public pages: a solid panel that is always on
   screen, with every tab in sight at every width (owner, 26 Dec 2026: the tabs could not be seen).
   From 1024px one row; below that the tabs get their own row and scroll sideways if they do not fit. */
export function Nav({ onOpenApp }: { onOpenApp: () => void }) {
  const { t } = useLang();
  const user = useSession();
  const page = useRoute().path[0] ?? "";
  const row = useRef<HTMLElement>(null);
  const links = [
    { k: "home.nav.lumora", href: "#/", on: page === "" },
    { k: "home.nav.about", href: "#/about", on: page === "about" },
    { k: "home.nav.hackathons", href: "#/hackathons", on: page === "hackathons" },
    { k: "home.nav.partners", href: "#/partners", on: page === "partners" },
    { k: "home.nav.contact", href: "#/contacts", on: page === "contacts" },
    // Lumora Connect last: a separate product (jobs live inside it, not in this menu)
    { k: "home.nav.connect", href: "#/connect", on: page === "connect" || page === "company" },
  ];
  const signedIn = !!user;
  const main = signedIn ? { k: "common.nav.openApp", act: onOpenApp } : { k: "common.nav.signUp", act: () => go("#/register") };

  // on a phone the current tab comes into view in its row
  useEffect(() => {
    const el = row.current, on = el?.querySelector<HTMLElement>("[aria-current]");
    if (el && on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
  }, [page]);

  return (
    <header className="fixed inset-x-0 top-0 z-40 px-2 pt-2 md:px-5 md:pt-3">
      <div className="mx-auto grid w-full max-w-[1200px] grid-cols-[auto_1fr] items-center gap-x-2 rounded-2xl border border-line bg-surface px-2.5 py-1.5 lg:grid-cols-[auto_1fr_auto] lg:px-4 lg:py-2">
        <a href="#/" onClick={(e) => onAnchor(e, "#/")} aria-label={t("common.brand")} className="flex min-h-11 shrink-0 items-center gap-2.5 text-[17px] font-semibold tracking-[-0.01em]">
          <LogoTile size={34} />
          Lumora
        </a>

        <nav ref={row} aria-label={t("landing.nav.label")} className="scrollbar-none relative col-span-2 row-start-2 flex overflow-x-auto border-t border-line pt-1 md:justify-between lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:justify-center lg:border-0 lg:pt-0">
          {links.map((l) => (
            <a key={l.href} href={l.href} onClick={(e) => onAnchor(e, l.href)} aria-current={l.on ? "page" : undefined} className={`relative inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-lg px-2.5 text-[14px] font-medium transition-colors md:px-3 md:text-[15px] xl:px-4 ${l.on ? "text-on-accent" : "text-ink hover:bg-tint"}`}>
              {l.on && <motion.span layoutId="nav-on" aria-hidden className="absolute inset-x-0 inset-y-1 rounded-lg bg-accent" transition={{ type: "spring", stiffness: 380, damping: 34 }} />}
              <span className="relative">{t(l.k)}</span>
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 lg:col-start-3">
          <ThemeToggle />
          <LangSwitch compact className="sm:hidden" />
          <LangSwitch className="hidden sm:inline-flex" />
          {!signedIn && (
            <button onClick={onOpenApp} className="hidden min-h-11 rounded-lg px-3 text-[15px] font-semibold text-ink transition-colors hover:bg-tint md:block">
              <Stable k="common.nav.signIn" />
            </button>
          )}
          <button onClick={main.act} className={`${btn.primary} whitespace-nowrap !px-3 !text-[13px] md:!px-4 md:!text-[14px]`}>
            {t(main.k)}
          </button>
        </div>
      </div>
    </header>
  );
}
