import { hideCls, useHideOnScroll } from "../lib/useHideOnScroll";
import { ThemeToggle } from "../components/ThemeToggle";
import { useEffect, useState, type MouseEvent } from "react";
import { Menu, X } from "lucide-react";
import { useLang } from "../i18n";
import { useSession } from "../api/hooks";
import { LogoTile, Shield } from "../components/Logo";
import { LangSwitch } from "../components/LangSwitch";
import { btn } from "../components/ui";
import { go, useRoute } from "../lib/router";
import { onAnchor, wrap, type Tone } from "./parts";
import { Stable } from "../i18n/Stable";

/* Site header for the Lumora home, Lumora Connect and the public pages.
   Links: Lumora (home), About, Hackathons, Partners, Contacts, Connect, text only (owner, 16 Dec:
   no icons, it should look more professional); the page you are on is marked.
   Desktop: links, language, sign in and one orange button.
   Phones: logo, the orange button and a menu with the same links as 48px rows.
   `tone`: the page opens with a colour band. At the top the header is clear and lies over the band in
   its colours; once the page has moved it is plain paper, as on the other pages. */
export function Nav({ onOpenApp, tone }: { onOpenApp: () => void; tone?: Tone }) {
  const { t } = useLang();
  const user = useSession();
  const [open, setOpen] = useState(false);
  // hides while scrolling down, back on any scroll up; stays while the phone menu is open
  const hidden = useHideOnScroll(open);
  const [top, setTop] = useState(true);
  useEffect(() => {
    const on = () => setTop(window.scrollY < 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const over = !!tone && top && !open;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onWide = () => window.innerWidth >= 1280 && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onWide);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onWide);
    };
  }, [open]);

  const page = useRoute().path[0] ?? "";
  const links = [
    // natural width, so the links sit close together in every language; the labels are short in all
    // three, so switching language moves them only a little
    { k: "home.nav.lumora", href: "#/", on: page === "" },
    { k: "home.nav.about", href: "#/about", on: page === "about" },
    { k: "home.nav.hackathons", href: "#/hackathons", on: page === "hackathons" },
    { k: "home.nav.partners", href: "#/partners", on: page === "partners" },
    { k: "home.nav.contact", href: "#/contacts", on: page === "contacts" },
    // Lumora Connect last: a separate product (jobs live inside it, not in this menu)
    { k: "home.nav.connect", href: "#/connect", on: page === "connect" || page === "company" },
  ];

  const signedIn = !!user;
  const main = signedIn
    ? { k: "common.nav.openApp", act: onOpenApp }
    : { k: "common.nav.signUp", act: () => go("#/register") };

  const follow = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    setOpen(false);
    onAnchor(e, href);
  };

  return (
    <header className={`fixed inset-x-0 top-0 z-40 border-b ${over ? `band-${tone} band-clear border-transparent` : "border-line bg-paper"} ${hideCls(hidden)}`}>
      <div className={`${wrap} flex h-16 items-center gap-4 md:h-18 xl:gap-4`}>
        <a href="#/" onClick={(e) => follow(e, "#/")} aria-label={t("common.brand")} className="flex min-h-11 shrink-0 items-center">
          {/* the mark alone: the nav already says "Lumora" next to it */}
          {over ? <Shield size={30} mono="currentColor" /> : <LogoTile size={34} />}
        </a>

        <nav aria-label={t("landing.nav.label")} className="ml-auto hidden items-center gap-1 xl:flex">
          {links.map((l) => (
            // the page you are on: bold, in the accent colour (nav-on adds a glow in the earlier palettes)
            <a key={l.href} href={l.href} onClick={(e) => follow(e, l.href)} aria-current={l.on ? "page" : undefined} className={`inline-flex items-center whitespace-nowrap rounded-lg px-3 py-2 text-[15px] transition-colors ${l.on ? "nav-on font-semibold text-accent" : "text-mist hover:bg-tint hover:text-ink"}`}>
              {t(l.k)}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2 xl:ml-2">
          <ThemeToggle className="hidden md:grid" />
          <LangSwitch className="hidden xl:inline-flex" />
          {!signedIn && (
            <button onClick={onOpenApp} className="hidden min-h-11 rounded-lg px-3 text-[15px] font-semibold text-ink transition-colors hover:bg-tint xl:block">
              <Stable k="common.nav.signIn" />
            </button>
          )}
          <button onClick={main.act} className={`${btn.primary} !hidden !min-h-11 !px-4 !text-[14px] whitespace-nowrap sm:!inline-flex`}>
            <Stable k={main.k} />
          </button>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? t("common.action.close") : t("common.nav.menu")}
            className="grid h-11 w-11 place-items-center rounded-lg border border-line text-ink transition-colors hover:bg-tint xl:hidden"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {open && (
        <div id="site-menu" className="border-t border-line bg-paper xl:hidden">
          <nav aria-label={t("landing.nav.label")} className={`${wrap} grid py-2`}>
            {links.map((l) => (
              <a key={l.href} href={l.href} onClick={(e) => follow(e, l.href)} aria-current={l.on ? "page" : undefined} className={`flex min-h-12 items-center border-b border-line text-[16px] last:border-b-0 ${l.on ? "nav-on font-semibold text-accent" : "text-ink/85"}`}>
                {t(l.k)}
              </a>
            ))}
          </nav>
          <div className={`${wrap} flex flex-wrap items-center justify-between gap-3 border-t border-line py-4`}>
            <ThemeToggle />
            <LangSwitch />
            <div className="flex flex-wrap gap-2">
              {!signedIn && (
                <button
                  onClick={() => {
                    setOpen(false);
                    onOpenApp();
                  }}
                  className={btn.ghost}
                >
                  <Stable k="common.nav.signIn" />
                </button>
              )}
              <button
                onClick={() => {
                  setOpen(false);
                  main.act();
                }}
                className={`${btn.primary} sm:hidden`}
              >
                <Stable k={main.k} />
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
