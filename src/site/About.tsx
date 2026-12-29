import { btn } from "../components/ui";
import { lumora, teamPhoto } from "../content/lumora";
import { t, useLang } from "../i18n";
import { Shot, SitePage, wrap } from "./Site";
import { useRounds } from "./data";

const big = "text-[clamp(42px,6vw,88px)] leading-[0.97]";
const h2 = "text-[clamp(32px,4.4vw,60px)] leading-[1.02]";
const out = { target: "_blank", rel: "noopener noreferrer" };

export function AboutPage({ to }: { to?: string }) {
  useLang();
  return (
    <SitePage to={to}>
      <section className={`${wrap} pt-[136px] md:pt-[140px]`}>
        <h1 className={`${big} max-w-[13ch]`}>{t("site.about.title")}</h1>
        <p className="mt-6 max-w-[58ch] text-[18px] md:text-[21px]">{t("site.about.text")}</p>
      </section>
      <div data-mosaic="frieze" data-pitch="84" className="mt-14 h-[168px] md:mt-20" />
      <section className={`${wrap} grid gap-10 pt-16 md:grid-cols-2 md:gap-16 md:pt-24`}>
        <Shot name="school21-teams" className="aspect-[4/3] rounded-xl" />
        <div className="self-center">
          <h2 className={h2}>{t("site.about.why.title")}</h2>
          <p className="mt-5 max-w-[52ch] text-[18px]">{t("site.about.why.1")}</p>
          <p className="mt-4 max-w-[52ch] text-[18px] text-mist">{t("site.about.why.2")}</p>
        </div>
      </section>
      <section id="team" className={`${wrap} pt-[100px] md:pt-[150px]`}>
        <h2 className={h2}>{t("site.about.team")}</h2>
        <ul className="mt-10 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-3 md:gap-x-8">
          {lumora.team.map((p) => (
            <li key={p.name}>
              <img src={teamPhoto(p.photo)} alt="" loading="lazy" className="aspect-[4/5] w-full rounded-xl bg-cloud object-cover" />
              <p className="mt-3 text-[18px] font-semibold leading-tight md:text-[20px]">{p.name}</p>
              <p className="mt-1 text-[15px] leading-snug text-mist">{t(`home.about.role.${p.key}`)}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className={`${wrap} grid gap-8 pb-24 pt-[100px] md:grid-cols-[1fr_1.5fr] md:gap-16 md:pb-32 md:pt-[150px]`}>
        <h2 className={h2}>{t("site.about.partners")}</h2>
        <p className="font-display text-[24px] font-bold leading-[1.35] tracking-[-0.015em] md:text-[32px]">{lumora.partners.join(", ")}</p>
      </section>
    </SitePage>
  );
}

export function PartnersPage({ to }: { to?: string }) {
  useLang();
  const { last } = useRounds();
  return (
    <SitePage to={to}>
      <section className="relative overflow-hidden md:min-h-[88svh]">
        <div data-mosaic="wall" data-erode="left bottom" data-pitch="120" className="absolute bottom-[40px] left-[54%] right-[-60px] top-[20px] hidden md:block" />
        <div className={`${wrap} relative pt-[136px] md:pt-[170px]`}>
          <h1 className={`${big} max-w-[10ch]`}>{t("site.partners.title")}</h1>
          <p className="mt-6 max-w-[40ch] text-[18px] md:text-[20px]">{t("site.partners.text")}</p>
          <a href={lumora.links.contact} {...out} className={`${btn.primary} mt-7`}>{t("site.partners.write")}</a>
        </div>
      </section>
      <div data-mosaic="frieze" data-pitch="84" className="mt-12 h-[168px] md:hidden" />
      <section className={`${wrap} pt-16 md:pt-24`}>
        <h2 className={h2}>{t("site.partners.how")}</h2>
        <dl className="mt-10 border-t-2 border-ink">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="grid gap-2 border-b border-line py-6 md:grid-cols-[1fr_1.5fr] md:gap-16 md:py-8">
              <dt className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em] md:text-[32px]">{t(`site.partners.${i}`)}</dt>
              <dd className="max-w-[56ch] text-[18px] text-mist">{t(`site.partners.${i}.t`)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className={`${wrap} grid gap-10 pb-24 pt-20 md:grid-cols-2 md:gap-16 md:pb-32 md:pt-28`}>
        <Shot name="school21-judge" className="aspect-[4/3] rounded-xl object-[50%_30%]" />
        <div className="self-center">
          {last && (
            <>
              <h2 className="text-[28px] md:text-[36px]">{t("site.partners.last")}</h2>
              <p className="mt-3 text-[20px]">{[...new Set([...last.sponsors, ...lumora.nextRound.partners])].join(", ")}</p>
            </>
          )}
          <a href={lumora.links.contact} {...out} className={`${btn.primary} mt-7`}>{t("site.partners.write")}</a>
        </div>
      </section>
    </SitePage>
  );
}

export function ContactsPage({ to }: { to?: string }) {
  useLang();
  const list: [string, string, string][] = [
    [t("site.contacts.channel"), "@thelumoraa", lumora.links.telegram],
    [t("site.contacts.bot"), "@Lumora_connect_bot", lumora.links.bot],
    ["Instagram", "lumora2025_", lumora.links.instagram],
    ["LinkedIn", "lumora-uz", lumora.links.linkedin],
  ];
  return (
    <SitePage to={to}>
      <section className={`${wrap} grid gap-12 pb-16 pt-[136px] md:grid-cols-2 md:gap-16 md:pt-[150px]`}>
        <div>
          <h1 className={big}>{t("site.contacts.title")}</h1>
          <p className="mt-6 max-w-[40ch] text-[18px] md:text-[20px]">{t("site.contacts.text")}</p>
          <a href={lumora.links.contact} {...out} className={`${btn.primary} mt-7`}>{t("site.contacts.write")}</a>
        </div>
        <ul className="self-end border-t-2 border-ink">
          {list.map(([k, v, href]) => (
            <li key={href} className="border-b border-line">
              <a href={href} {...out} className="group flex min-h-16 flex-wrap items-center justify-between gap-x-6 py-3">
                <span className="text-[17px] text-mist">{k}</span>
                <span className="text-[19px] font-semibold group-hover:text-accent">{v}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
      <div data-mosaic="wall" data-erode="top" data-pitch="110" className="h-[52svh] max-h-[460px]" />
    </SitePage>
  );
}
