import { ExternalLink, Send } from "lucide-react";
import { lumora } from "../content/lumora";
import { useLang } from "../i18n";
import { Stable } from "../i18n/Stable";
import { btn } from "../components/ui";
import { PageHero } from "./Home";
import { Proof } from "./Proof";
import { SitePage } from "./SitePage";
import { Fade, Section, SectionHead } from "./parts";

/* #/partners: for companies and organizations that want to back a Lumora round.
   Real numbers and partners come from src/content/lumora.ts (via Proof); the formats are the ways
   partners already take part in rounds. Texts: the "home" dictionary, keys partners.*. */

const WHY = ["talent", "case", "brand", "hire"] as const;
const FORMATS = ["case", "venue", "prize", "jury"] as const;

export function PartnersPage({ to }: { to?: string }) {
  useLang();
  return (
    <SitePage to={to}>
      <PageHero
        kicker="home.partners.kicker"
        title={<Stable k="home.partners.title" />}
        text={
          <>
            <p>
              <Stable k="home.partners.lead" vars={{ students: lumora.numbers.students.toLocaleString("ru-RU"), regions: lumora.numbers.regions }} />
            </p>
            <a href={lumora.links.contact} target="_blank" rel="noopener noreferrer" className={`${btn.primary} mt-6`}>
              <Send size={17} aria-hidden /> <Stable k="home.partners.write" />
            </a>
          </>
        }
        photoName="school21-judge"
      />
      <Proof />

      <Section id="why" className="border-t border-line">
        <Fade>
          <SectionHead title={<Stable k="home.partners.whyTitle" />} lead={<Stable k="home.partners.whyLead" />} />
          <dl className="grid gap-x-10 gap-y-8 md:grid-cols-2">
            {WHY.map((k) => (
              <div key={k} className="min-w-0 border-t border-line pt-5">
                <dt className="text-[19px] font-semibold">
                  <Stable k={`home.partners.why.${k}`} />
                </dt>
                <dd className="mt-2 max-w-[56ch] text-[15px] leading-relaxed text-mist">
                  <Stable k={`home.partners.why.${k}.text`} />
                </dd>
              </div>
            ))}
          </dl>
        </Fade>
      </Section>

      <Section id="formats" className="border-t border-line">
        <Fade>
          <SectionHead title={<Stable k="home.partners.formatsTitle" />} lead={<Stable k="home.partners.formatsLead" />} />
          <ul className="grid gap-3">
            {FORMATS.map((k) => (
              <li key={k} className="grid gap-2 rounded-xl border border-line bg-surface p-5 md:grid-cols-[260px_minmax(0,1fr)] md:items-baseline md:gap-8 md:p-6">
                <span className="text-[17px] font-semibold">
                  <Stable k={`home.partners.format.${k}`} />
                </span>
                <span className="text-[15px] leading-relaxed text-mist">
                  <Stable k={`home.partners.format.${k}.text`} />
                </span>
              </li>
            ))}
          </ul>
        </Fade>
      </Section>

      <Section id="write" className="border-t border-line">
        <Fade className="grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <h2 className="text-[clamp(26px,3.2vw,40px)] leading-tight tracking-[-0.025em]">
              <Stable k="home.partners.ctaTitle" />
            </h2>
            <p className="mt-3 max-w-[62ch] text-[16px] text-mist">
              <Stable k="home.partners.ctaText" />
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href={lumora.links.contact} target="_blank" rel="noopener noreferrer" className={btn.primary}>
              <Send size={17} aria-hidden /> <Stable k="home.partners.write" />
            </a>
            <a href={lumora.links.telegram} target="_blank" rel="noopener noreferrer" className={btn.ghost}>
              @thelumoraa <ExternalLink size={15} aria-hidden />
            </a>
          </div>
        </Fade>
      </Section>
    </SitePage>
  );
}
