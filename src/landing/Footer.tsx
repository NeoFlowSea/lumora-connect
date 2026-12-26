import { useLang } from "../i18n";
import { lumora } from "../content/lumora";
import { Shield } from "../components/Logo";
import { CEILING, UZ } from "../content/uzPhotos";
import { isExternal, onAnchor, wrap } from "./parts";
import { sectionLink } from "../lib/router";
import { Stable } from "../i18n/Stable";
import { useSession } from "../api/hooks";
import { canSeeConnect } from "../lib/access";

/* Every link goes to a real route, a section of the home or Connect page, or a real Lumora channel. */
export function Footer() {
  const { t } = useLang();
  const connect = canSeeConnect(useSession());
  const columns: { h: string; l: [string, string][] }[] = [
    {
      h: t("landing.footer.students"),
      l: [
        [t("landing.footer.createProfile"), "#/register?type=talent"],
        [t("landing.footer.nextRound"), sectionLink("hackathons", "hackathons")],
        [t("landing.footer.projects"), sectionLink("hackathons", "talent")],
      ],
    },
    // companies come with Lumora Connect
    ...(!connect ? [] : [{
      h: t("landing.footer.companies"),
      l: [
        [t("landing.footer.registerCompany"), "#/register?type=company"],
        [t("landing.footer.howCompanies"), sectionLink("connect", "for-companies")],
        [t("landing.footer.faq"), sectionLink("connect", "faq")],
        [t("common.nav.signIn"), "#/login"],
      ] as [string, string][],
    }]),
    {
      h: t("home.footer.lumora"),
      l: [
        [t("home.nav.about"), "#/about"],
        [t("home.nav.hackathons"), "#/hackathons"],
        [t("home.nav.connect"), "#/connect"],
        [t("home.nav.partners"), "#/partners"],
        [t("home.nav.contact"), "#/contacts"],
        ["Telegram", lumora.links.telegram],
        ["Instagram", lumora.links.instagram],
        ["LinkedIn", lumora.links.linkedin],
      ],
    },
  ];

  return (
    <footer data-night>
      <div className="relative bg-[#0b1030] pb-20 text-white md:pb-0">
      <div className={`${wrap} grid gap-10 py-12 sm:grid-cols-2 md:grid-cols-[1.5fr_1fr_1fr_1fr] md:py-16`}>
        <div>
          <a href="#/" onClick={(e) => onAnchor(e, "#/")} aria-label={t("common.brand")} className="inline-flex min-h-11 items-center">
            <span className="flex items-center gap-3 text-[26px] font-semibold tracking-[-0.02em]">
              <Shield size={34} mono="currentColor" /> Lumora
            </span>
          </a>
          <p className="mt-4 max-w-[48ch] text-[14px] text-white/80"><Stable k="common.footer.tagline" /></p>
        </div>
        {columns.map((c) => (
          <nav key={c.h} aria-label={c.h}>
            <h2 className="text-[17px] font-semibold tracking-normal">{c.h}</h2>
            <ul className="mt-2 text-[15px] text-white/80">
              {c.l.map(([label, href]) => (
                <li key={href}>
                  <a
                    href={href}
                    onClick={(e) => onAnchor(e, href)}
                    {...(isExternal(href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="inline-flex min-h-11 items-center transition-colors hover:text-white md:min-h-9"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/20">
        <div className={`${wrap} flex flex-col gap-3 py-5 text-[13px] text-white/80 md:flex-row md:items-center md:justify-between`}>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span>© 2026 Lumora</span>
            <a href="#/privacy" className="inline-flex min-h-11 items-center hover:text-white md:min-h-0">
              <Stable k="common.footer.privacy" />
            </a>
            <a href="#/terms" className="inline-flex min-h-11 items-center hover:text-white md:min-h-0">
              <Stable k="common.footer.terms" />
            </a>
          </div>
          {/* the licences ask to name the authors */}
          <p className="max-w-[70ch] text-[12px] leading-relaxed md:text-right">
            {t("home.footer.photos")}{" "}
            {[...Object.values(UZ), CEILING].map((p, i) => (
              <span key={p.page}>
                {i > 0 && ", "}
                <a href={p.page} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">{p.credit}</a> ({p.licence})
              </span>
            ))}
          </p>
        </div>
      </div>
      </div>
    </footer>
  );
}
