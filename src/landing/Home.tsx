import type { ReactNode } from "react";
import { Building2, Check, ExternalLink, GraduationCap, Instagram, Linkedin, Send } from "lucide-react";
import { LogoTile, Shield } from "../components/Logo";
import { fmtDate, locale, useLang } from "../i18n";
import { lumora, nextRoundOpen, teamPhoto } from "../content/lumora";
import { btn } from "../components/ui";
import { sectionLink } from "../lib/router";
import { Proof } from "./Proof";
import { NextHackathon } from "./NextHackathon";
import { Faq } from "./Faq";
import { SitePage } from "./SitePage";
import { HeroPhotos } from "./HeroPhotos";
import { RegionMap } from "./RegionMap";
import { CodeRegister } from "./CodeRegister";
import { StepsLoop } from "./StepsLoop";
import { Shape, ShapeField, type Placed } from "./Shapes";
import { Band, Fade, Rise, Section, SectionHead, isExternal, onAnchor, spotMove, wrap, type Tone } from "./parts";
import { Stable } from "../i18n/Stable";

/* Lumora home, #/. Short on purpose, one thought per screen: what Lumora is, how the day goes, why, the
   next round, past rounds, numbers and partners, a word to partners. The detailed pages (pages.tsx) carry
   the rest and reuse the sections below. Facts: src/content/lumora.ts.
   Elements with data-guide are the stops of the guide cursor (GuideCursor.tsx). */
export function Home({ to }: { to?: string }) {
  return (
    <SitePage to={to} tone="cobalt">
      <HomeHero />
      <Day />
      <Why />
      {nextRoundOpen() ? <NextHackathon /> : <Planned />}
      <Recent />
      <Proof />
      <ToPartners />
    </SitePage>
  );
}

const follow = "inline-flex min-h-14 items-center justify-center rounded-lg bg-accent px-8 text-[17px] font-semibold text-on-accent transition-colors hover:bg-accent-deep";

const HERO_SHAPES: Placed[] = [
  // left: the arch and the star of the tilework, cropped by the edge
  { kind: "star", color: "sun", at: { left: "-7vw", bottom: "20%" }, w: "clamp(120px,21vw,330px)", rot: 12, drift: 60, only: "md" },
  { kind: "arch", color: "mint", at: { left: "5vw", bottom: "-9vw" }, w: "clamp(130px,23vw,360px)", rot: -8, drift: -40, only: "md" },
  { kind: "arch", color: "white", line: true, at: { left: "7.2vw", bottom: "-7vw" }, w: "clamp(130px,23vw,360px)", rot: -2, drift: -70, only: "md" },
  { kind: "slab", color: "orange", at: { left: "11vw", top: "19%" }, w: "clamp(70px,9.5vw,150px)", rot: 14, drift: -90, only: "md" },
  { kind: "burst", color: "white", at: { left: "10vw", top: "17.5%" }, w: "clamp(26px,3vw,48px)", rot: 12, drift: -150, only: "md" },
  { kind: "code", color: "white", at: { left: "31vw", bottom: "9%" }, w: "clamp(40px,4.6vw,72px)", rot: -10, drift: -120, only: "md" },
  // right
  { kind: "half", color: "mint", at: { right: "-3vw", top: "25%" }, w: "clamp(90px,12vw,190px)", rot: -62, drift: 80, only: "md" },
  { kind: "shield", color: "orange", at: { right: "9vw", bottom: "20%" }, w: "clamp(100px,14vw,220px)", rot: 16, drift: -60, only: "md" },
  { kind: "shield", color: "white", line: true, at: { right: "7.6vw", bottom: "22.5%" }, w: "clamp(100px,14vw,220px)", rot: 16, drift: -110, only: "md" },
  { kind: "slab", color: "sun", at: { right: "-8vw", bottom: "-9vw" }, w: "clamp(180px,27vw,420px)", rot: -34, drift: 40, only: "md" },
  { kind: "wave", color: "white", at: { right: "27vw", bottom: "8%" }, w: "clamp(60px,8vw,120px)", rot: -14, drift: -100, only: "md" },
  { kind: "tri", color: "white", line: true, at: { right: "17vw", top: "18%" }, w: "clamp(22px,2.6vw,40px)", rot: 20, drift: -160, only: "md" },
  { kind: "ring", color: "white", at: { left: "4vw", bottom: "46%" }, w: "clamp(28px,3.4vw,52px)", drift: -140, only: "md" },
  // phones: a strip above the text and one below it
  { kind: "slab", color: "orange", at: { left: "8%", top: "13%" }, w: "76px", rot: 14, drift: -50, only: "phone" },
  { kind: "burst", color: "white", at: { left: "5%", top: "12%" }, w: "28px", rot: 12, drift: -80, only: "phone" },
  { kind: "half", color: "mint", at: { right: "-22px", top: "15%" }, w: "96px", rot: -62, drift: 40, only: "phone" },
  { kind: "star", color: "sun", at: { left: "-44px", bottom: "-12px" }, w: "150px", rot: 12, drift: 30, only: "phone" },
  { kind: "arch", color: "mint", at: { left: "82px", bottom: "-58px" }, w: "104px", rot: -8, drift: -20, only: "phone" },
  { kind: "shield", color: "orange", at: { right: "26px", bottom: "18px" }, w: "84px", rot: 16, drift: -30, only: "phone" },
  { kind: "shield", color: "white", line: true, at: { right: "18px", bottom: "28px" }, w: "84px", rot: 16, drift: -60, only: "phone" },
];

function HomeHero() {
  useLang();
  return (
    <Band id="top" tone="cobalt" shapes={HERO_SHAPES} className="flex min-h-[100svh] items-center">
      <div className="mx-auto max-w-[820px] pb-36 pt-44 text-center md:pb-24 md:pt-28">
        <h1 data-guide="title" className="select-none text-balance text-[clamp(38px,5.7vw,80px)] font-semibold leading-[1.03] tracking-[-0.04em]"><Stable k="home.hero.title" /></h1>
        <p className="mx-auto mt-8 max-w-[46ch] text-[18px] leading-relaxed text-mist md:text-[21px]"><Stable k="home.hero.steps" /></p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          {nextRoundOpen() ? (
            // several cities on one day: the button leads to the block where people pick their city
            <CodeRegister href={sectionLink("", "hackathons")} />
          ) : (
            // after the round: follow the channel for the next one
            <a href={lumora.links.telegram} target="_blank" rel="noreferrer" className={follow}>
              <Stable k="landing.next.follow" />
            </a>
          )}
          <a href="#/hackathons" className="inline-flex min-h-14 items-center justify-center rounded-lg border-2 border-line px-8 text-[17px] font-semibold transition-colors hover:border-ink hover:bg-tint">
            <Stable k="home.more" />
          </a>
        </div>
      </div>
    </Band>
  );
}

/* What Lumora is in one sentence, then the day itself: morning, during the day, evening. */
function Day() {
  useLang();
  const steps = [
    { key: "case", edge: "border-mint", art: <CaseArt /> },
    { key: "prototype", edge: "border-sun", art: <PrototypeArt /> },
    { key: "pitch", edge: "border-orange", art: <PitchArt /> },
  ];
  return (
    <Section id="about">
      <div className="relative">
        <p data-guide="title" className="max-w-[24ch] text-[clamp(28px,3.6vw,46px)] font-semibold leading-[1.15] tracking-[-0.03em]">
          <Stable k="home.about.why" />
        </p>
        <More href="#/about" />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 hidden w-[30%] lg:block">
          <div className="absolute left-[4%] top-[8%] w-10"><Shape kind="burst" color="orange" /></div>
          <div className="absolute left-[42%] top-[-6%] w-12"><Shape kind="shield" color="cobalt" /></div>
          <div className="absolute right-0 top-[22%] w-14"><Shape kind="dot" color="sun" /></div>
          <div className="absolute left-[50%] top-[50%] w-9 rotate-12"><Shape kind="tri" color="ink" line /></div>
          <div className="absolute left-[22%] top-[74%] w-11"><Shape kind="star" color="mint" /></div>
        </div>
      </div>
      <ol className="mt-14 grid gap-5 md:mt-20 md:grid-cols-3 md:gap-8">
        {steps.map((s, i) => (
          <Rise key={s.key} i={i} className={`flex min-w-0 flex-col items-center rounded-xl border-[3px] ${s.edge} px-6 pb-9 pt-10 text-center`}>
            <div className="h-28 w-40">{s.art}</div>
            <h2 className="mt-6 text-[22px]"><Stable k={`home.format.${s.key}`} /></h2>
            <p className="mt-2 text-[16px] text-mist"><Stable k={`home.format.when.${s.key}`} /></p>
          </Rise>
        ))}
      </ol>
    </Section>
  );
}

const at = (left: string, top: string, w: string, rot = 0) => ({ position: "absolute" as const, left, top, width: w, transform: `rotate(${rot}deg)` });

/** a brief with a question on it */
function CaseArt() {
  return (
    <div className="relative h-full">
      <div style={at("24%", "2%", "52%", -6)}><Shape kind="square" color="mint" /></div>
      <div style={at("35%", "22%", "26%", -6)}><Shape kind="wave" color="ink" /></div>
      <div style={at("35%", "46%", "26%", -6)}><Shape kind="wave" color="ink" /></div>
      <div style={at("66%", "50%", "27%")}><Shape kind="dot" color="cobalt" /></div>
      <div style={at("6%", "8%", "14%")}><Shape kind="burst" color="orange" /></div>
    </div>
  );
}

/** a screen with code, coming together */
function PrototypeArt() {
  return (
    <div className="relative h-full">
      <div style={at("14%", "14%", "72%")}><Shape kind="slab" color="cobalt" /></div>
      <div style={at("33%", "31%", "34%")}><Shape kind="code" color="white" /></div>
      <div style={at("2%", "62%", "24%", 12)}><Shape kind="star" color="sun" /></div>
      <div style={at("76%", "-2%", "20%")}><Shape kind="ring" color="orange" /></div>
      <div style={at("78%", "66%", "17%", -12)}><Shape kind="square" color="mint" /></div>
    </div>
  );
}

/** the three places */
function PitchArt() {
  return (
    <div className="relative h-full">
      <div style={at("8%", "50%", "26%")}><Shape kind="arch" color="mint" /></div>
      <div style={at("35%", "28%", "30%")}><Shape kind="arch" color="orange" /></div>
      <div style={at("66%", "58%", "24%")}><Shape kind="arch" color="cobalt" /></div>
      <div style={at("42%", "-4%", "16%", 10)}><Shape kind="star" color="sun" /></div>
      <div style={at("78%", "22%", "14%", 20)}><Shape kind="burst" color="orange" /></div>
    </div>
  );
}

function Why() {
  useLang();
  return (
    <Section className="!pt-4 md:!pt-8">
      <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
        <div>
          <h2 data-guide="title" className="text-[clamp(30px,3.8vw,48px)] tracking-[-0.03em]"><Stable k="home.about.title" /></h2>
          <div data-guide="text" className="mt-7 grid gap-3 text-[17px] leading-relaxed text-mist">
            <p><Stable k="home.about.lead" /></p>
            <p><Stable k="home.about.fact3" /></p>
          </div>
          <div className="mt-4"><More href="#/about" /></div>
        </div>
        <HeroPhotos />
      </div>
    </Section>
  );
}

const PLANNED_SHAPES: Placed[] = [
  { kind: "star", color: "sun", at: { right: "4vw", top: "20%" }, w: "clamp(140px,19vw,300px)", rot: 10, drift: -60, only: "md" },
  { kind: "ring", color: "white", at: { right: "20vw", top: "19%" }, w: "clamp(30px,3.6vw,56px)", drift: -120, only: "md" },
  { kind: "square", color: "mint", at: { right: "27vw", top: "52%" }, w: "clamp(26px,3vw,46px)", rot: 22, drift: -90, only: "md" },
  { kind: "shield", color: "cobalt", at: { right: "13vw", bottom: "12%" }, w: "clamp(56px,6.4vw,100px)", rot: -10, drift: -40, only: "md" },
  { kind: "tri", color: "white", line: true, at: { right: "11.4vw", bottom: "9%" }, w: "clamp(26px,3vw,46px)", rot: 14, drift: -110, only: "md" },
  { kind: "arch", color: "cobalt", at: { left: "3vw", bottom: "-7vw" }, w: "clamp(120px,13vw,200px)", rot: 14, drift: 30, only: "md" },
  { kind: "burst", color: "white", at: { right: "32vw", top: "14%" }, w: "clamp(28px,3vw,46px)", drift: -140, only: "md" },
  { kind: "star", color: "sun", at: { right: "-34px", top: "24px" }, w: "120px", rot: 10, drift: -30, only: "phone" },
  { kind: "shield", color: "cobalt", at: { right: "72px", top: "34px" }, w: "44px", rot: -10, drift: -20, only: "phone" },
];

/* The orange screen: no round is open, the next one is announced in the channel. */
function Planned() {
  useLang();
  return (
    <Band id="hackathons" tone="orange" shapes={PLANNED_SHAPES} className="scroll-mt-16">
      <div className="max-w-[620px] pb-24 pt-44 md:pb-48 md:pt-40">
        <h2 data-guide="title" className="text-[clamp(32px,4.6vw,60px)] leading-[1.05] tracking-[-0.035em]"><Stable k="landing.next.noneTitle" /></h2>
        <p data-guide="text" className="mt-8 max-w-[44ch] text-[18px] leading-relaxed text-mist md:text-[20px]"><Stable k="landing.next.noneText" /></p>
        <a href={lumora.links.telegram} target="_blank" rel="noreferrer" className={`${follow} mt-10`}>
          <Stable k="landing.next.follow" />
        </a>
      </div>
    </Band>
  );
}

/* The last three rounds; the full list is on the Hackathons page. */
function Recent() {
  const { t, tp } = useLang();
  const date = (iso: string) => fmtDate(new Date(`${iso}T12:00`), { day: "numeric", month: "long", year: "numeric" });
  const marks = ["bg-orange", "bg-sun", "bg-mint"];
  return (
    <Section id="rounds">
      <h2 data-guide="title" className="text-[clamp(30px,3.8vw,48px)] tracking-[-0.03em]"><Stable k="landing.rounds.title" /></h2>
      <ul className="mt-10 grid gap-10 md:mt-14 md:grid-cols-3 md:gap-8">
        {lumora.rounds.slice(0, 3).map((r, i) => (
          <Rise key={r.id} i={i} className="min-w-0">
            <span aria-hidden className={`block h-2 w-14 rounded-full ${marks[i]}`} />
            <h3 className="mt-5 text-[26px]"><Stable k={`home.city.${r.city}`} /></h3>
            <p className="mt-2 text-[16px] text-mist">{date(r.date)}</p>
            <p className="text-[16px] text-mist">{[r.venue, r.teams ? tp("landing.rounds.teams", r.teams, { n: r.teams }) : ""].filter(Boolean).join(", ")}</p>
            {r.podium[0] && <p className="mt-2 text-[16px] font-medium">{t("landing.rounds.winner", { team: r.podium[0] })}</p>}
          </Rise>
        ))}
      </ul>
      <div className="mt-8"><More href="#/hackathons" /></div>
    </Section>
  );
}

function ToPartners() {
  useLang();
  return (
    <section id="to-partners" className="relative overflow-hidden py-28 md:py-40">
      <ShapeField
        items={[
          { kind: "slab", color: "orange", at: { left: "4vw", top: "26%" }, w: "clamp(90px,12vw,190px)", rot: 12, drift: -50, only: "md" },
          { kind: "slab", color: "cobalt", line: true, at: { left: "5.4vw", top: "22%" }, w: "clamp(90px,12vw,190px)", rot: 12, drift: -90, only: "md" },
          { kind: "tri", color: "sun", line: true, at: { left: "16vw", bottom: "20%" }, w: "38px", rot: 8, drift: -120, only: "md" },
          { kind: "dot", color: "mint", at: { left: "26vw", bottom: "8%" }, w: "52px", drift: -60, only: "md" },
          { kind: "star", color: "sun", at: { right: "4vw", top: "24%" }, w: "clamp(120px,14vw,220px)", rot: 6, drift: -40, only: "md" },
          { kind: "burst", color: "mint", at: { right: "21vw", bottom: "18%" }, w: "42px", drift: -130, only: "md" },
          { kind: "wave", color: "cobalt", at: { right: "25vw", top: "8%" }, w: "84px", drift: -90, only: "md" },
          { kind: "slab", color: "orange", at: { left: "-14px", top: "20px" }, w: "84px", rot: 12, only: "phone" },
          { kind: "star", color: "sun", at: { right: "-18px", bottom: "20px" }, w: "88px", rot: 6, only: "phone" },
          { kind: "dot", color: "mint", at: { left: "40px", bottom: "34px" }, w: "30px", only: "phone" },
        ]}
      />
      <div className={`${wrap} relative text-center`}>
        <h2 data-guide="title" className="mx-auto max-w-[18ch] text-[clamp(30px,3.8vw,48px)] tracking-[-0.03em]"><Stable k="home.partners.ctaTitle" /></h2>
        <p className="mx-auto mt-7 max-w-[46ch] text-[17px] leading-relaxed text-mist"><Stable k="home.partners.ctaText" /></p>
        <a href="#/partners" className={`${follow} mt-8`}><Stable k="home.nav.partners" /></a>
      </div>
    </section>
  );
}

/** the shapes on the right of a page's opening band, by its colour */
const PAGE_SHAPES: Record<Tone, Placed[]> = {
  orange: PLANNED_SHAPES,
  cobalt: [],
  mint: [
    { kind: "slab", color: "cobalt", at: { right: "5vw", top: "24%" }, w: "clamp(150px,21vw,330px)", rot: -10, drift: -50, only: "md" },
    { kind: "code", color: "white", at: { right: "12vw", top: "33%" }, w: "clamp(56px,7vw,112px)", rot: -10, drift: -90, only: "md" },
    { kind: "star", color: "sun", at: { right: "25vw", bottom: "14%" }, w: "clamp(60px,8vw,130px)", rot: 14, drift: -70, only: "md" },
    { kind: "arch", color: "orange", at: { right: "4vw", bottom: "-5vw" }, w: "clamp(90px,11vw,180px)", rot: 8, drift: 20, only: "md" },
    { kind: "burst", color: "ink", at: { right: "31vw", top: "20%" }, w: "44px", drift: -140, only: "md" },
    { kind: "slab", color: "cobalt", at: { right: "-18px", top: "76px" }, w: "104px", rot: -10, only: "phone" },
    { kind: "star", color: "sun", at: { right: "92px", top: "84px" }, w: "38px", rot: 14, only: "phone" },
  ],
  sun: [
    { kind: "shield", color: "cobalt", at: { right: "9vw", top: "19%" }, w: "clamp(130px,17vw,270px)", rot: 10, drift: -50, only: "md" },
    { kind: "shield", color: "ink", line: true, at: { right: "7vw", top: "22%" }, w: "clamp(130px,17vw,270px)", rot: 10, drift: -100, only: "md" },
    { kind: "half", color: "orange", at: { right: "24vw", bottom: "12%" }, w: "clamp(80px,10vw,160px)", rot: -14, drift: -70, only: "md" },
    { kind: "dot", color: "mint", at: { right: "4vw", bottom: "10%" }, w: "clamp(50px,6vw,96px)", drift: -30, only: "md" },
    { kind: "wave", color: "ink", at: { right: "28vw", top: "20%" }, w: "80px", drift: -130, only: "md" },
    { kind: "shield", color: "cobalt", at: { right: "14px", top: "80px" }, w: "64px", rot: 10, only: "phone" },
    { kind: "dot", color: "mint", at: { right: "88px", top: "112px" }, w: "28px", only: "phone" },
  ],
};

/** top of the detailed pages: one colour, the title and a short text; shapes or `aside` on the right */
export function PageHero({ tone, title, text, aside }: { tone: Tone; title: ReactNode; text: ReactNode; aside?: ReactNode }) {
  useLang();
  return (
    <Band id="top" tone={tone} shapes={aside ? undefined : PAGE_SHAPES[tone]} className="flex items-center md:min-h-[86svh]">
      <div className={`pb-20 md:py-32 ${aside ? "grid items-center gap-12 pt-28 md:grid-cols-[1.35fr_0.65fr] md:gap-16" : "pt-48"}`}>
        <div className="max-w-[640px]">
          <h1 data-guide="title" className="select-none text-balance text-[clamp(36px,5vw,68px)] font-semibold leading-[1.04] tracking-[-0.038em]">{title}</h1>
          <div data-guide="text" className="mt-8 max-w-[56ch] text-[17px] leading-relaxed text-mist md:text-[19px]">{text}</div>
        </div>
        {aside}
      </div>
    </Band>
  );
}

/** "Learn more" link in a section head on the home page */
function More({ href }: { href: string }) {
  return (
    <a href={href} className="mt-3 inline-flex min-h-11 items-center text-[17px] font-medium text-sky underline decoration-2 underline-offset-[6px] hover:decoration-4">
      <Stable k="home.more" />
    </a>
  );
}

const card = "spot rounded-xl border border-line bg-surface p-6 transition-colors hover:border-sky md:p-8";

/** why Lumora, the team in short and the cities. On the About page the team gets its own section, so `team` is off. */
export function About({ more = false, team = true, head = true }: { more?: boolean; team?: boolean; head?: boolean }) {
  useLang();
  return (
    <Section id="about">
      <Fade>
        {head && <SectionHead title={<Stable k="home.about.title" />} lead={<Stable k="home.about.lead" />} aside={more ? <More href="#/about" /> : undefined} />}
        <div className={`grid gap-4 ${team ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
          <div onMouseMove={spotMove} className={card}>
            <h3 className="text-[20px]"><Stable k="home.about.whyTitle" /></h3>
            <p className="mt-4 text-[17px] font-medium leading-snug"><Stable k="home.about.why" /></p>
            <p className="mt-3 text-[15px] leading-relaxed text-mist"><Stable k="home.about.whyMore" /></p>
            {/* facts from src/content/lumora.ts: the first round, the numbers, how cases and juries work */}
            <ul className="mt-5 grid gap-3 border-t border-line pt-5 text-[15px] leading-relaxed">
              {[
                <Stable key="1" k="home.about.fact1" />,
                <Stable key="2" k="home.about.fact2" vars={{ rounds: lumora.numbers.hackathons, regions: lumora.numbers.regions, students: lumora.numbers.students.toLocaleString(locale()) }} />,
                <Stable key="3" k="home.about.fact3" />,
                <Stable key="4" k="home.about.fact4" />,
              ].map((f, n) => (
                <li key={n} className="flex gap-2.5">
                  <Check size={18} aria-hidden className="mt-0.5 shrink-0 text-accent" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>

          {team && (
            <div onMouseMove={spotMove} className={card}>
              <h3 className="text-[20px]"><Stable k="home.about.teamTitle" /></h3>
              <p className="mt-1 text-[15px] text-mist"><Stable k="home.about.teamText" /></p>
              <ul className="mt-5 grid gap-3">
                {lumora.team.map((m) => (
                  <li key={m.name}>
                    <div className="text-[16px] font-semibold">{m.name}</div>
                    <div className="text-[14px] text-mist"><Stable k={`home.about.role.${m.key}`} /></div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* the logo, the slogan and the three numbers: fills the row next to "What Lumora is" */}
          <div className="flex flex-col justify-between gap-10 rounded-xl bg-blue-deep p-6 text-white md:p-8">
            <div>
              <Shield size={60} />
              <p className="mt-6 max-w-[22ch] text-[clamp(24px,2.6vw,32px)] font-semibold leading-[1.15] tracking-[-0.02em]">
                <Stable texts={lumora.slogans.hero} />
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-4 border-t border-white/20 pt-5">
              {[
                { n: `${lumora.numbers.hackathons}+`, k: "home.about.n.rounds" },
                { n: String(lumora.numbers.regions), k: "home.about.n.regions" },
                { n: `${lumora.numbers.students.toLocaleString(locale())}+`, k: "home.about.n.students" },
              ].map((x) => (
                <div key={x.k} className="min-w-0">
                  <dt className="sr-only"><Stable k={x.k} /></dt>
                  <dd className="text-[clamp(22px,2.4vw,30px)] font-bold leading-none tabular-nums">{x.n}</dd>
                  <dd aria-hidden className="mt-1.5 text-[13px] text-white/80"><Stable k={x.k} /></dd>
                </div>
              ))}
            </dl>
          </div>

          {/* every region on a map; hover shows the rounds and photos from there */}
          <RegionMap />
        </div>
      </Fade>
    </Section>
  );
}

/** the core team with photos, as on the previous site's About page */
export function Team() {
  useLang();
  return (
    <Section id="team">
      <Fade>
        <SectionHead
          title={
            <>
              <Stable k="home.about.teamTitle" /> <span className="text-sky"><Stable k="home.about.teamText" /></span>
            </>
          }
          lead={<Stable k="home.about.teamLine" />}
        />
        <div className="rounded-xl border border-line p-5 md:p-8">
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h3 className="text-[clamp(22px,2.6vw,30px)] tracking-[-0.02em]"><Stable k="home.about.core" /></h3>
            <p className="text-[15px] text-mist"><Stable k="home.about.coreLine" /></p>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
            {lumora.team.map((m, i) => (
              <Rise key={m.name} i={i} className="min-w-0 rounded-xl border border-line bg-surface p-2 transition-colors hover:border-accent sm:p-3">
                <img
                  src={teamPhoto(m.photo)}
                  alt={m.name}
                  width={400}
                  height={500}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/5] w-full rounded-lg bg-cloud object-cover"
                />
                <div className="px-1 pb-1 pt-3 sm:pt-4">
                  <div className="break-words text-[15px] font-semibold leading-snug tracking-[-0.01em] sm:text-[17px]">{m.name}</div>
                  <div className="mt-0.5 text-[13px] text-sky sm:text-[14px]"><Stable k={`home.about.role.${m.key}`} /></div>
                </div>
              </Rise>
            ))}
          </ul>
        </div>
      </Fade>
    </Section>
  );
}

/** the four stages of a round, what the jury sees, and the share of real cases */
export function Format({ more = false }: { more?: boolean }) {
  useLang();
  return (
    <Section id="format">
      <Fade>
        <SectionHead title={<Stable k="home.format.title" />} lead={<Stable k="home.format.lead" />} aside={more ? <More href="#/hackathons" /> : undefined} />
        <StepsLoop />

        <div className="mt-4 grid gap-4 md:grid-cols-[1.6fr_1fr]">
          <div className="rounded-xl border border-line p-6 md:p-8">
            <h3 className="text-[19px]"><Stable k="home.format.deliverTitle" /></h3>
            <ul className="mt-5 grid gap-3 sm:grid-cols-3">
              {lumora.deliverables.map((d) => (
                <li key={d} className="flex items-start gap-2.5 text-[16px]">
                  <Check size={18} aria-hidden className="mt-1 shrink-0 text-sky" />
                  <Stable k={`home.format.d.${d}`} />
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col justify-center rounded-xl bg-surface p-6 md:p-8">
            <div className="text-[clamp(34px,4vw,48px)] font-semibold leading-none tracking-[-0.03em] text-accent tabular-nums">{lumora.numbers.realCases}%</div>
            <div className="mt-2 text-[14px] text-mist"><Stable k="home.format.cases" /></div>
            <p className="mt-4 text-[14px] text-mist"><Stable k="home.format.team" /></p>
          </div>
        </div>
      </Fade>
    </Section>
  );
}

export function ConnectBand() {
  useLang();
  return (
    <Section id="connect">
      <div className="grid items-center gap-6 rounded-xl bg-surface p-7 md:grid-cols-[1fr_auto] md:gap-10 md:p-10">
        <div>
          <h2 className="text-[clamp(24px,2.8vw,34px)] tracking-[-0.025em]"><Stable k="home.connect.title" /></h2>
          <p className="mt-3 max-w-[70ch] text-[16px] text-mist"><Stable k="home.connect.text" /></p>
        </div>
        <a href="#/connect" className={btn.secondary}>
          <Stable k="home.connect.cta" />
        </a>
      </div>
    </Section>
  );
}

export function LumoraFaq() {
  return <Faq area="home.faq" keys={["who", "experience", "team", "dates"]} />;
}

/** three routes to Lumora and the official channels. On the Contacts page the hero carries the heading, so `head` is off. */
export function Contact({ more = false, head = true }: { more?: boolean; head?: boolean }) {
  useLang();
  const routes = [
    { key: "students", href: sectionLink("hackathons", "hackathons"), icon: <GraduationCap size={22} aria-hidden /> },
    { key: "companies", href: lumora.links.contact, icon: <Building2 size={22} aria-hidden /> },
    { key: "organizers", href: lumora.links.contact, icon: <LogoTile size={28} /> },
  ];
  const channels: [string, string, ReactNode][] = [
    ["Telegram", lumora.links.telegram, <Send key="t" size={18} aria-hidden />],
    ["Instagram", lumora.links.instagram, <Instagram key="i" size={18} aria-hidden />],
    ["LinkedIn", lumora.links.linkedin, <Linkedin key="l" size={18} aria-hidden />],
  ];
  const ext = (href: string) => (isExternal(href) ? { target: "_blank", rel: "noopener noreferrer" } : {});
  return (
    <Section id="contact">
      <Fade>
        {head && <SectionHead title={<Stable k="home.contact.title" />} lead={<Stable k="home.contact.lead" />} aside={more ? <More href="#/contacts" /> : undefined} />}
        <ul className="grid gap-4 md:grid-cols-3">
          {routes.map((r, i) => (
            <Rise key={r.key} i={i} className="flex flex-col rounded-xl border border-line bg-surface p-6 transition-colors hover:border-sky md:p-8">
              <span className="flex items-center gap-2.5 text-[13px] font-medium text-sky">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-tint text-sky">{r.icon}</span>
                <Stable k={`home.contact.${r.key}`} />
              </span>
              <h3 className="mt-2 text-[20px]"><Stable k={`home.contact.${r.key}.title`} /></h3>
              <div className="mt-auto pt-6">
                <a href={r.href} onClick={(e) => onAnchor(e, r.href)} {...ext(r.href)} className={btn.secondary}>
                  <Stable k={`home.contact.${r.key}.cta`} />
                  {isExternal(r.href) && <ExternalLink size={16} aria-hidden />}
                </a>
              </div>
            </Rise>
          ))}
        </ul>
        <div className="mt-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="text-[15px] text-mist">
            <p><Stable k="home.contact.note" /></p>
            <p><Stable k="home.contact.channels" /></p>
          </div>
          <ul className="flex flex-wrap gap-2">
            {channels.map(([label, href, icon]) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line px-4 text-[15px] font-medium transition-colors hover:border-sky hover:bg-tint">
                  {icon}
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </Fade>
    </Section>
  );
}

/** what to put in the first message, from the previous site's contact page */
export function FirstMessage() {
  useLang();
  return (
    <Section id="first-message">
      <Fade className="grid gap-6 rounded-xl bg-surface p-7 md:grid-cols-[1fr_1fr] md:gap-10 md:p-10">
        <div>
          <h2 className="text-[clamp(24px,2.8vw,34px)] tracking-[-0.025em]"><Stable k="home.contacts.firstTitle" /></h2>
          <p className="mt-3 max-w-[60ch] text-[16px] text-mist"><Stable k="home.contacts.firstText" /></p>
        </div>
        <ol className="grid content-center gap-4">
          {[1, 2, 3].map((n) => (
            <li key={n} className="grid grid-cols-[32px_1fr] items-center gap-4">
              <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full border border-sky/40 text-[14px] font-semibold text-sky">
                {n}
              </span>
              <span className="text-[17px] font-medium"><Stable k={`home.contacts.first${n}`} /></span>
            </li>
          ))}
        </ol>
      </Fade>
    </Section>
  );
}
