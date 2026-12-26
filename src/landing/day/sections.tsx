import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useInView } from "framer-motion";
import { fmtDate, locale, useLang } from "../../i18n";
import { Stable } from "../../i18n/Stable";
import { CASES } from "../../content/cases";
import { lumora, nextRoundOpen, photo } from "../../content/lumora";
import { UZ_REGIONS, UZ_VIEWBOX } from "../../content/uzMap";
import { sectionLink } from "../../lib/router";
import { CodeRegister } from "../CodeRegister";
import { HeroPhotos } from "../HeroPhotos";
import { CountUp } from "../Proof";
import { Section, wrap } from "../parts";
import { Skyline } from "./Skyline";
import { star8 } from "./Sky";

/* The home page as one hackathon day, hour by hour. data-guide marks the stops of the guide cursor and
   data-time the hour the sky and the cursor's clock show there. The hours inside Programme are the real
   programme of a round (migration 0019); the hours of the other sections are only the light of the day. */

const big = "inline-flex min-h-14 items-center justify-center rounded-xl px-7 text-center text-[17px] font-semibold transition-colors";
const primary = `${big} bg-accent text-on-accent hover:bg-accent-deep`;
const outline = `${big} border-2 border-ink/25 hover:border-ink`;
const h2 = "text-[clamp(30px,3.7vw,50px)] font-bold leading-[1.1] tracking-[-0.022em]";

function Title({ k, time, className = "" }: { k: string; time: string; className?: string }) {
  return (
    <h2 data-guide data-time={time} className={`${h2} ${className}`}>
      <Stable k={k} />
    </h2>
  );
}

/* 08:00, sunrise over the city */
export function Dawn() {
  useLang();
  return (
    <section id="top" className="relative flex min-h-[100svh] flex-col overflow-hidden">
      <div className={`${wrap} flex flex-1 flex-col justify-center pb-10 pt-44 lg:pt-40`}>
        <h1 data-guide data-time="8:00" className="max-w-[13ch] text-[clamp(38px,5.6vw,78px)] font-bold leading-[1.04] tracking-[-0.03em]">
          <Stable k="home.day.title" />
        </h1>
        <p className="mt-8 max-w-[38ch] text-[18px] leading-relaxed md:text-[20px]">
          <Stable k="home.day.lead" />
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          {nextRoundOpen() ? (
            <CodeRegister href={sectionLink("", "hackathons")} />
          ) : (
            <a href={lumora.links.telegram} target="_blank" rel="noreferrer" className={primary}>
              <Stable k="landing.next.follow" />
            </a>
          )}
          <a href={sectionLink("", "programme")} className={`${outline} bg-surface`}>
            <Stable k="home.day.start" />
          </a>
        </div>
      </div>
      <Skyline className="h-[150px] md:h-[200px]" />
    </section>
  );
}

/* 09:30, who runs it */
export function Morning() {
  useLang();
  return (
    <Section id="about">
      <div className="grid items-center gap-12 md:grid-cols-[1.15fr_0.85fr] md:gap-16">
        <div>
          <h2 data-guide data-time="9:30" className="text-[clamp(26px,3vw,40px)] font-bold leading-[1.2] tracking-[-0.018em]">
            <Stable k="home.about.why" />
          </h2>
          <p className="mt-8 max-w-[52ch] text-[18px] leading-relaxed text-mist">
            <Stable k="home.about.fact1" />
          </p>
          <a href="#/about" className={`${outline} mt-8`}>
            <Stable k="home.nav.about" />
          </a>
        </div>
        <HeroPhotos />
      </div>
    </Section>
  );
}

const PROGRAMME: { time: string; k: string; art: ReactNode }[] = [
  {
    // a pass on a ribbon
    time: "11:00",
    k: "checkin",
    art: (
      <>
        <path d="M22 4L32 24L42 4" stroke="var(--color-accent)" strokeWidth="5" />
        <rect x="14" y="22" width="36" height="38" rx="6" fill="var(--color-lamp)" />
        <path d="M22 32H30V40H22ZM34 32H42V40H34ZM22 44H30V52H22ZM35 45H41V51H35Z" fill="#17174a" />
      </>
    ),
  },
  {
    // the case in an envelope
    time: "11:30",
    k: "opening",
    art: (
      <>
        <path d="M14 8H50V40H14Z" fill="#fff" stroke="#17174a" strokeWidth="3" />
        <path d="M22 17H42M22 25H36" stroke="#17174a" strokeWidth="3" />
        <path d="M6 26L32 44L58 26V56Q58 60 54 60H10Q6 60 6 56Z" fill="var(--color-rose)" />
      </>
    ),
  },
  {
    // heads together over a laptop
    time: "12:00",
    k: "work1",
    art: (
      <>
        <rect x="12" y="14" width="40" height="28" rx="4" fill="#17174a" />
        <path d="M27 22L21 28L27 34M37 22L43 28L37 34" stroke="var(--color-lamp)" strokeWidth="3" fill="none" />
        <path d="M4 46H60L55 55H9Z" fill="var(--color-accent)" />
      </>
    ),
  },
  {
    // tea in a piala
    time: "13:20",
    k: "break",
    art: (
      <>
        <path d="M24 6Q19 12 24 18M36 4Q31 11 36 18" stroke="var(--color-mist)" strokeWidth="3" fill="none" />
        <path d="M10 24H54Q53 48 38 53H26Q11 48 10 24Z" fill="#fff" stroke="#17174a" strokeWidth="3" />
        <path d="M13 32H51Q50 38 47 42H17Q14 38 13 32Z" fill="var(--color-accent)" />
        <path d="M24 53H40V59H24Z" fill="#17174a" />
      </>
    ),
  },
  {
    // the prototype comes together
    time: "13:40",
    k: "work2",
    art: (
      <>
        <rect x="17" y="4" width="30" height="56" rx="6" fill="#17174a" />
        <rect x="21" y="11" width="22" height="38" rx="2" fill="#fff" />
        <path d={star8(32, 26, 8)} fill="var(--color-lamp)" />
        <path d="M25 40H39M25 45H34" stroke="var(--color-accent)" strokeWidth="3" />
      </>
    ),
  },
  {
    // the microphone
    time: "15:00",
    k: "pitch",
    art: (
      <>
        <rect x="23" y="4" width="18" height="32" rx="9" fill="var(--color-rose)" />
        <path d="M14 26Q14 46 32 46T50 26M32 46V58M22 59H42" stroke="#17174a" strokeWidth="4" fill="none" />
      </>
    ),
  },
];

/* 11:00-16:00, the programme; every line is a stop */
export function Programme() {
  useLang();
  return (
    <Section id="programme" className="!pb-10">
      <Title k="home.day.programme" time="10:30" className="max-w-[20ch]" />
      <p className="mt-5 max-w-[52ch] text-[18px] leading-relaxed text-mist"><Stable k="home.day.programme.text" /></p>
      <ol className="mt-10 md:mt-14">
        {PROGRAMME.map((p) => (
          <li key={p.k} className="grid grid-cols-[1fr_92px] items-start gap-x-4 border-t border-ink/20 py-9 md:grid-cols-[130px_1fr_220px] md:items-center md:gap-x-10 md:py-8">
            <span className="col-start-1 mb-3 text-[17px] font-semibold tabular-nums text-mist md:mb-0 md:text-[22px]">{p.time}</span>
            {/* the 3D thing stands here (scene3d.ts); the drawing shows until it is ready */}
            <span data-prop={p.k} aria-hidden className="col-start-2 row-span-2 row-start-1 block aspect-square w-[88px] self-center md:col-start-3 md:row-span-1 md:w-[184px]">
              <svg viewBox="0 0 64 64" strokeLinejoin="round" strokeLinecap="round" fill="none" className="flat-only h-full w-full p-3 md:p-10">
                {p.art}
              </svg>
            </span>
            <div className="col-start-1 md:col-start-2 md:row-start-1">
              <h3 data-guide data-time={p.time} className="text-[clamp(21px,2.2vw,30px)] font-bold tracking-[-0.015em]">
                <Stable k={`home.day.p.${p.k}`} />
              </h3>
              <p className="mt-3 max-w-[46ch] text-[16px] leading-relaxed text-mist md:text-[18px]">
                <Stable k={`home.day.p.${p.k}.text`} />
              </p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

const SECONDS = 60;

/* 16:00, try it yourself: a real case from a past round and a minute for an idea */
export function DrawCase() {
  const { t, lang } = useLang();
  const [i, setI] = useState(-1);
  const [left, setLeft] = useState<number | null>(null);
  const c = i >= 0 ? CASES[i % CASES.length] : null;
  const round = c && lumora.rounds.find((r) => r.id === c.round);

  useEffect(() => {
    if (!left) return;
    const id = window.setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  const draw = () => {
    setI((x) => (x < 0 ? Math.floor(Math.random() * CASES.length) : x + 1));
    setLeft(null);
  };

  return (
    <Section id="case">
      <div className="grid items-center gap-12 md:grid-cols-2 md:gap-16">
        <div>
          <Title k="home.day.case" time="16:00" />
          <p className="mt-8 max-w-[46ch] text-[18px] leading-relaxed text-mist">
            <Stable k="home.day.case.text" />
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={draw} className={primary}>
              <Stable k={c ? "home.day.case.other" : "home.day.case.draw"} />
            </button>
            {c && left === null && (
              <button type="button" onClick={() => setLeft(SECONDS)} className={outline}>
                <Stable k="home.day.case.go" />
              </button>
            )}
          </div>
        </div>

        {/* a stack of envelopes; the drawn one turns over */}
        <div className="relative mx-auto aspect-[4/3] w-full max-w-[480px]" style={{ perspective: 1200 }}>
          <div aria-hidden className="absolute inset-0 translate-x-3 translate-y-4 rotate-[4deg] rounded-2xl bg-accent" />
          <div aria-hidden className="absolute inset-0 -rotate-2 rounded-2xl bg-rose" />
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={i}
              initial={{ rotateY: 90, y: -18 }}
              animate={{ rotateY: 0, y: 0 }}
              exit={{ x: "55%", rotate: 14, opacity: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className={`absolute inset-0 flex flex-col rounded-2xl p-6 text-[#17174a] md:p-8 ${c ? "bg-white" : "bg-lamp"}`}
              aria-live="polite"
            >
              {c && round ? (
                <>
                  <span className="text-[14px] font-medium text-[#4b4f7a]">
                    {t(`home.region.${c.region}`)}, {fmtDate(new Date(`${round.date}T12:00`), { month: "long", year: "numeric" })}
                  </span>
                  <p className="my-auto text-[clamp(20px,2.3vw,29px)] font-semibold leading-[1.2] tracking-[-0.02em]">{c.text[lang]}</p>
                  {left === null ? (
                    <span className="text-[14px] text-[#4b4f7a]">{round.podium[0] && t("landing.rounds.winner", { team: round.podium[0] })}</span>
                  ) : left > 0 ? (
                    <div className="flex items-center gap-4">
                      <span className="font-pixel text-[18px] tabular-nums">{String(left).padStart(2, "0")}</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#e3ebfb]">
                        <span className="block h-full rounded-full bg-[#1e4fa3]" style={{ width: `${(left / SECONDS) * 100}%` }} />
                      </span>
                    </div>
                  ) : (
                    <span className="text-[16px] font-semibold text-[#1e4fa3]">{t("home.day.case.done")}</span>
                  )}
                </>
              ) : (
                <svg viewBox="0 0 100 60" aria-hidden className="m-auto w-3/5" fill="none" stroke="#17174a" strokeWidth="3" strokeLinejoin="round">
                  <path d="M6 6H94V54H6Z" />
                  <path d="M6 8L50 36L94 8" />
                  <path d={star8(50, 36, 9)} fill="#fff" />
                </svg>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </Section>
  );
}

/** who stood on the podium of the latest round with results; prizes as the jury gave them (migration 0037) */
const PODIUM = { round: "r-tashkent-2026-12", prizes: [1_500_000, 1_000_000, 500_000] };

/* 17:30, golden hour: the podium and the rounds before it */
export function Awards() {
  const { t, tp } = useLang();
  const date = (iso: string) => fmtDate(new Date(`${iso}T12:00`), { day: "numeric", month: "long", year: "numeric" });
  const last = lumora.rounds.find((r) => r.id === PODIUM.round)!;
  const others = lumora.rounds.filter((r) => r.id !== PODIUM.round).slice(0, 4);
  const steps = [
    { place: 2, h: "h-[120px] md:h-[170px]", cls: "bg-[#2f63c4] text-white" },
    { place: 1, h: "h-[170px] md:h-[250px]", cls: "bg-lamp text-[#17174a]" },
    { place: 3, h: "h-[84px] md:h-[115px]", cls: "bg-white text-[#17174a]" },
  ];
  return (
    <Section id="rounds">
      <Title k="home.day.awards" time="17:00" />
      <p className="mt-8 text-[18px] text-mist">
        {t(`home.city.${last.city}`)}, {date(last.date)}, {last.venue}, {tp("landing.rounds.teams", last.teams, { n: last.teams })}
      </p>
      <ol className="mt-12 grid max-w-[900px] grid-cols-3 items-end md:mt-14">
        {steps.map((s, i) => (
          <motion.li
            key={s.place}
            style={{ transformOrigin: "bottom" }}
            initial={{ scaleY: 0.35, opacity: 0 }}
            whileInView={{ scaleY: 1, opacity: 1 }}
            viewport={{ once: true, margin: "-15% 0px" }}
            transition={{ duration: 0.7, delay: [0.18, 0.36, 0][i], ease: [0.22, 1, 0.36, 1] }}
            className="min-w-0 text-center"
          >
            <p className="break-words text-[15px] font-semibold leading-tight md:text-[26px] md:tracking-[-0.02em]">{last.podium[s.place - 1]}</p>
            <p className="mt-1 text-[12px] tabular-nums text-ink/80 md:text-[16px]">{t("home.day.sum", { sum: PODIUM.prizes[s.place - 1].toLocaleString(locale()) })}</p>
            <div data-prop={`step${s.place}`} className={`relative mt-9 grid place-items-center md:mt-14 ${s.h} ${s.cls.replace(/bg-\S+/, "")}`}>
              <span aria-hidden className={`flat-only absolute inset-0 ${s.cls}`} />
              <span className="relative text-[48px] font-bold leading-none tracking-[-0.03em] md:text-[88px]">{s.place}</span>
            </div>
          </motion.li>
        ))}
      </ol>
      <div className="mt-10 md:mt-14">
        <ul className="divide-y divide-ink/20 border-y border-ink/20">
          {others.map((r) => (
            <li key={r.id} className="grid gap-x-6 py-3.5 text-[16px] sm:grid-cols-[1.2fr_1fr_1fr]">
              <span className="font-semibold">{REGION[r.city] ? t(`home.region.${REGION[r.city]}`) : r.city}</span>
              <span className="text-mist">{date(r.date)}</span>
              <span className="text-mist">{r.venue}</span>
            </li>
          ))}
        </ul>
      </div>
      <a href={sectionLink("hackathons", "hackathons")} className={`${outline} mt-8`}>
        <Stable k="home.day.allRounds" />
      </a>
    </Section>
  );
}
const REGION: Record<string, string> = {
  Tashkent: "tashkent", Andijan: "andijan", Guliston: "syrdarya", Bukhara: "bukhara", Nukus: "karakalpakstan", Samarkand: "samarkand",
  Fergana: "fergana", Karshi: "kashkadarya", Namangan: "namangan", Jizzakh: "jizzakh", Surkhandarya: "surkhandarya",
};

/* 19:30, the country after dark: regions where a round took place have their lights on */
export function NightMap() {
  const { t, tp } = useLang();
  const box = useRef<SVGSVGElement>(null);
  const seen = useInView(box, { once: true, margin: "-25% 0px" });
  const [on, setOn] = useState<string | null>(null);
  const count = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of lumora.rounds) for (const c of r.city.split(",")) {
      const k = REGION[c.trim()];
      if (k) m[k] = (m[k] ?? 0) + 1;
    }
    return m;
  }, []);
  const lit = UZ_REGIONS.filter((r) => count[r.key]);
  const stats = [
    { v: lumora.numbers.hackathons, s: "+", l: "landing.proof.hackathons" },
    { v: lumora.numbers.students, s: "+", l: "landing.proof.students" },
    { v: lumora.numbers.partners, s: "+", l: "landing.proof.partners" },
  ];
  return (
    <Section id="map">
      <Title k="home.day.map" time="19:30" className="max-w-[18ch]" />
      <div className="mt-10 grid items-center gap-10 md:mt-14 lg:grid-cols-[1.7fr_1fr] lg:gap-14">
        <svg ref={box} data-scene viewBox={UZ_VIEWBOX} role="group" aria-label={t("home.about.citiesTitle")} className="h-auto w-full overflow-visible" onMouseLeave={() => setOn(null)}>
          {/* the thickness of the relief */}
          <g aria-hidden>
            {UZ_REGIONS.map((r) => (
              <motion.path key={r.key} d={r.d} initial={false} animate={{ y: count[r.key] && seen ? 16 : 7 }} transition={{ duration: 0.9 }} fill={count[r.key] ? "#a86d12" : "#1b1850"} stroke={count[r.key] ? "#a86d12" : "#1b1850"} strokeWidth="1.5" strokeLinejoin="round" />
            ))}
          </g>
          {UZ_REGIONS.map((r) => {
            const has = !!count[r.key];
            const at = lit.findIndex((x) => x.key === r.key);
            return (
              <motion.path
                key={r.key}
                d={r.d}
                tabIndex={0}
                role="button"
                aria-pressed={on === r.key}
                aria-label={t(`home.region.${r.key}`)}
                onMouseEnter={() => setOn(r.key)}
                onFocus={() => setOn(r.key)}
                onClick={() => setOn(r.key)}
                initial={false}
                animate={{ fill: has && seen ? (on === r.key ? "#fff3cf" : "#ffc53d") : on === r.key ? "#5a55b0" : "#3a368a" }}
                transition={{ duration: 0.5, delay: on || !has ? 0 : at * 0.12 }}
                stroke="#17174a"
                strokeOpacity={0.55}
                strokeWidth={r.key === "tashkent" ? 0.8 : 1.4}
                strokeLinejoin="round"
                className="cursor-pointer outline-none"
              />
            );
          })}
          {lit.map((r, i) => (
            <motion.path
              key={r.key}
              d={star8(r.cx, r.cy, r.key === "tashkent" ? 9 : 10 + Math.min(6, count[r.key] * 1.5))}
              fill="#1e4fa3"
              stroke="#ffffff"
              strokeWidth="2.5"
              pointerEvents="none"
              initial={false}
              animate={{ scale: seen ? 1 : 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.2 + i * 0.09 }}
            />
          ))}
        </svg>
        <div>
          <div className="min-h-[96px]" aria-live="polite">
            <p className="text-[24px] font-semibold tracking-[-0.02em]">{on ? t(`home.region.${on}`) : t("home.day.map.hint")}</p>
            <p className="mt-1 text-[17px] text-mist">{on ? (count[on] ? tp("home.day.map.rounds", count[on], { n: count[on] }) : t("home.map.soon")) : t("home.day.map.text", { n: lit.length })}</p>
          </div>
          <dl className="mt-8 grid grid-cols-3 gap-4 border-t-2 border-line pt-6 lg:grid-cols-1 lg:gap-5">
            {stats.map((s) => (
              <div key={s.l} className="lg:flex lg:items-baseline lg:gap-4">
                <dd className="text-[clamp(26px,3.6vw,48px)] font-semibold leading-none tracking-[-0.035em] text-accent">
                  <CountUp to={s.v} suffix={s.s} />
                </dd>
                <dt className="mt-2 text-[14px] leading-snug text-mist lg:mt-0 lg:text-[16px]"><Stable k={s.l} /></dt>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Section>
  );
}

/* 21:00, lights out: the next round and partners */
export function Tomorrow() {
  useLang();
  return (
    <Section id="next" className="!pt-6">
      <div className="grid gap-12 md:grid-cols-2 md:gap-16">
        <div>
          <Title k={nextRoundOpen() ? "landing.next.title" : "landing.next.noneTitle"} time="20:30" className="!text-[clamp(28px,3.4vw,44px)]" />
          <p className="mt-8 max-w-[44ch] text-[17px] leading-relaxed text-mist"><Stable k="landing.next.noneText" /></p>
          <a href={lumora.links.telegram} target="_blank" rel="noreferrer" className={`${primary} mt-7`}><Stable k="landing.next.follow" /></a>
        </div>
        <div>
          {/* not a stop: two side by side would make the cursor dash across */}
          <h2 className={`${h2} !text-[clamp(28px,3.4vw,44px)]`}><Stable k="home.partners.ctaTitle" /></h2>
          <p className="mt-8 max-w-[44ch] text-[17px] leading-relaxed text-mist"><Stable k="home.partners.ctaText" /></p>
          <a href="#/partners" className={`${outline} mt-7`}><Stable k="home.nav.partners" /></a>
        </div>
      </div>
    </Section>
  );
}

/** a photo in a pointed arch */
export function ArchPhoto({ name }: { name: string }) {
  return <img src={photo(name, 800)} alt={lumora.photos[name]} width={800} height={1000} decoding="async" className="day-arch mx-auto aspect-[4/5] w-full max-w-[400px] bg-cloud object-cover" />;
}
