import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { fmtDate, locale, useLang } from "../../i18n";
import { Stable } from "../../i18n/Stable";
import { CASES } from "../../content/cases";
import { lumora, nextRoundOpen, photo } from "../../content/lumora";
import { CEILING } from "../../content/uzPhotos";
import { UZ_REGIONS, UZ_VIEWBOX } from "../../content/uzMap";
import { sectionLink } from "../../lib/router";
import { CodeRegister } from "../CodeRegister";
import { HeroPhotos } from "../HeroPhotos";
import { CountUp } from "../Proof";
import { wrap } from "../parts";
import { View } from "./View";

/* The home page: real places seen through windows with depth, and calm paper pages between them with the
   photos of real rounds. The cursor's route (Route.tsx) runs through all of it: data-guide is a heading it
   passes, data-block the text it goes round, data-time the hour its clock shows there. The hours in Programme
   are the real programme of a round (migration 0019). */

const big = "inline-flex min-h-14 items-center justify-center rounded-lg px-7 text-center text-[17px] font-semibold transition-colors";
const primary = `${big} bg-accent text-on-accent hover:bg-accent-deep`;
const outline = `${big} border border-ink/35 hover:border-ink`;
const light = `${big} bg-white text-[var(--color-ink-solid)] hover:bg-white/85`;
const glass = `${big} border border-white/60 text-white hover:border-white hover:bg-white/10`;
const h2 = "text-[clamp(30px,3.7vw,50px)] font-bold leading-[1.1] tracking-[-0.022em]";

/** an opaque page between two views; `edge` draws the tiled border on its top, `lane` keeps the road on one side */
function Page({ id, edge = true, lane, children }: { id?: string; edge?: boolean; lane?: number; children: ReactNode }) {
  return (
    <section id={id} className="relative bg-paper">
      {edge && <div aria-hidden className="girih" />}
      {lane && <div aria-hidden data-way={`${lane} 0.96`} className="absolute inset-0" />}
      {/* phones leave the right edge to the route */}
      <div className={`${wrap} py-20 max-md:pr-12 md:py-28`}>{children}</div>
    </section>
  );
}

/** `lane`: where the road runs beside this section, a share of the width; without it, just past the text */
function Title({ k, time, lane, className = "" }: { k: string; time?: string; lane?: number; className?: string }) {
  return (
    <h2 data-guide data-time={time} data-lane={lane} className={`${h2} ${className}`}>
      <Stable k={k} />
    </h2>
  );
}

/** the name of the place in the corner of a view */
const Place = ({ k }: { k: string }) => {
  const { t } = useLang();
  return <p className={`${wrap} absolute inset-x-0 bottom-5 text-[14px] font-medium text-white [text-shadow:0_1px_8px_rgb(0_0_0/0.55)] md:bottom-7 md:text-[15px]`}>{t(`home.day.place.${k}`)}</p>;
};

export function Opening() {
  useLang();
  return (
    <View id="top" name="registan" way="0.765 0.48, 0.62 0.96" className="flex min-h-[100svh] items-start" scrim="bg-gradient-to-b from-[#140c33]/70 via-[#140c33]/20 to-transparent">
      <div className={`${wrap} relative pt-40 text-center lg:pt-[15vh]`}>
        <h1 data-guide data-time="8:00" className="mx-auto max-w-[14ch] text-[clamp(38px,6vw,84px)] font-bold leading-[1.04] tracking-[-0.03em]">
          <Stable k="home.day.title" />
        </h1>
        <p className="mx-auto mt-7 max-w-[38ch] text-[18px] leading-relaxed md:text-[20px]">
          <Stable k="home.day.lead" />
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {nextRoundOpen() ? (
            <CodeRegister href={sectionLink("", "hackathons")} />
          ) : (
            <a href={lumora.links.telegram} target="_blank" rel="noreferrer" className={light}>
              <Stable k="landing.next.follow" />
            </a>
          )}
          <a href={sectionLink("", "programme")} className={glass}>
            <Stable k="home.day.start" />
          </a>
        </div>
      </div>
      <Place k="registan" />
    </View>
  );
}

export function Morning() {
  useLang();
  return (
    <Page id="about">
      <div className="grid items-center gap-12 md:grid-cols-[1fr_0.9fr] md:gap-28">
        <div data-block>
          <h2 data-guide data-time="9:30" className="text-[clamp(26px,2.8vw,38px)] font-bold leading-[1.22] tracking-[-0.018em]">
            <Stable k="home.about.why" />
          </h2>
          <p className="mt-7 max-w-[52ch] text-[18px] leading-relaxed text-mist">
            <Stable k="home.about.fact1" />
          </p>
          <a href="#/about" className={`${outline} mt-8`}>
            <Stable k="home.nav.about" />
          </a>
        </div>
        <HeroPhotos />
      </div>
    </Page>
  );
}

/** a view with nothing on it but the place and the cursor's way across */
export const Khiva = () => (
  <View name="khiva" way="0.26 0.1, 0.76 0.92" className="h-[78svh] min-h-[420px]">
    <Place k="khiva" />
  </View>
);
export const Chimgan = () => (
  <View name="chimgan" way="0.7 0.08, 0.2 0.94" className="h-[82svh] min-h-[420px]">
    <Place k="chimgan" />
  </View>
);
export const Zinda = () => (
  <View name="zinda" way="0.56 0.08, 0.88 0.94" className="h-[88svh] min-h-[420px]">
    <Place k="zinda" />
  </View>
);

const PROGRAMME: { time: string; k: string; photo?: string }[] = [
  { time: "11:00", k: "checkin", photo: "school21-hallway" },
  { time: "11:30", k: "opening", photo: "andijan-room" },
  { time: "12:00", k: "work1", photo: "school21-teams" },
  { time: "13:20", k: "break" },
  { time: "13:40", k: "work2", photo: "bukhara-build" },
  { time: "15:00", k: "pitch", photo: "school21-pitch" },
];

/* 11:00-16:00, the programme, with photos of real rounds; every line is a point of the route */
export function Programme() {
  useLang();
  return (
    <Page id="programme">
      <div data-block>
        <Title k="home.day.programme" time="10:30" />
        <p className="mt-6 max-w-[52ch] text-[18px] leading-relaxed text-mist">
          <Stable k="home.day.programme.text" />
        </p>
      </div>
      <ol className="mt-12 md:mt-16">
        {PROGRAMME.map((p) => (
          <li key={p.k} className="grid gap-x-10 gap-y-5 border-t border-line py-8 md:grid-cols-[90px_minmax(0,1fr)_minmax(0,430px)] md:gap-x-10 md:py-10">
            <span className="text-[17px] font-semibold tabular-nums text-sky md:pt-1.5 md:text-[21px]">{p.time}</span>
            <div data-block className="md:max-w-[400px]">
              <h3 data-guide data-time={p.time} className="text-[clamp(21px,2.1vw,28px)] font-bold tracking-[-0.015em]">
                <Stable k={`home.day.p.${p.k}`} />
              </h3>
              <p className="mt-4 text-[17px] leading-relaxed text-mist">
                <Stable k={`home.day.p.${p.k}.text`} />
              </p>
            </div>
            {p.photo && <img src={photo(p.photo, 800)} alt={lumora.photos[p.photo]} width={800} height={533} loading="lazy" decoding="async" className="aspect-[3/2] w-full rounded-md bg-cloud object-cover" />}
          </li>
        ))}
      </ol>
    </Page>
  );
}

const SECONDS = 60;

/* a real case from a past round and a minute to think about it, under a painted ceiling of Shah-i-Zinda */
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
    <Page id="case">
      <div className="grid items-center gap-12 md:grid-cols-[1fr_1.15fr] md:gap-28">
        <div data-block>
          <Title k="home.day.case" time="16:00" />
          <p className="mt-6 max-w-[46ch] text-[18px] leading-relaxed text-mist">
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

        <div className="relative grid min-h-[360px] place-items-center overflow-hidden rounded-md md:min-h-[440px]">
          <motion.img src={CEILING.photo} alt="" loading="lazy" decoding="async" initial={false} animate={{ scale: 1.5, rotate: Math.max(0, i) * 7 }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }} className="absolute inset-0 h-full w-full object-cover" />
          <AnimatePresence mode="wait" initial={false}>
            {c && round && (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 22 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="relative m-5 flex w-[min(420px,calc(100%-40px))] flex-col gap-6 rounded-md bg-white p-6 text-[var(--color-ink-solid)] md:p-8"
                aria-live="polite"
              >
                <span className="text-[14px] text-[#4b4f7a]">
                  {t(`home.region.${c.region}`)}, {fmtDate(new Date(`${round.date}T12:00`), { month: "long", year: "numeric" })}
                </span>
                <p className="text-[clamp(20px,1.9vw,25px)] font-semibold leading-[1.28] tracking-[-0.012em]">{c.text[lang]}</p>
                {left === null ? (
                  <span className="text-[14px] text-[#4b4f7a]">{round.podium[0] && t("landing.rounds.winner", { team: round.podium[0] })}</span>
                ) : left > 0 ? (
                  <div className="flex items-center gap-4">
                    <span className="w-8 text-[20px] font-semibold tabular-nums">{left}</span>
                    <span className="h-1 flex-1 bg-[#dfe6f4]">
                      <span className="block h-full bg-[#1e4fa3] transition-[width] duration-1000 ease-linear" style={{ width: `${(left / SECONDS) * 100}%` }} />
                    </span>
                  </div>
                ) : (
                  <span className="text-[16px] font-semibold text-[#1e4fa3]">{t("home.day.case.done")}</span>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Page>
  );
}

/** who stood on the podium of the latest round with results; prizes as the jury gave them (migration 0037) */
const PODIUM = { round: "r-tashkent-2026-12", prizes: [1_500_000, 1_000_000, 500_000] };

const REGION: Record<string, string> = {
  Tashkent: "tashkent", Andijan: "andijan", Guliston: "syrdarya", Bukhara: "bukhara", Nukus: "karakalpakstan", Samarkand: "samarkand",
  Fergana: "fergana", Karshi: "kashkadarya", Namangan: "namangan", Jizzakh: "jizzakh", Surkhandarya: "surkhandarya",
};

export function Awards() {
  const { t, tp } = useLang();
  const date = (iso: string) => fmtDate(new Date(`${iso}T12:00`), { day: "numeric", month: "long", year: "numeric" });
  const last = lumora.rounds.find((r) => r.id === PODIUM.round)!;
  const others = lumora.rounds.filter((r) => r.id !== PODIUM.round).slice(0, 5);
  return (
    <Page id="rounds" lane={0.8}>
      <div data-block>
        <Title k="home.day.awards" time="17:00" lane={0.8} />
        <p className="mt-6 text-[18px] text-mist">
          {t(`home.city.${last.city}`)}, {date(last.date)}, {last.venue}, {tp("landing.rounds.teams", last.teams, { n: last.teams })}
        </p>
      </div>
      <ol className="mt-10 max-w-[880px] md:mt-14">
        {last.podium.map((team, i) => (
          <li key={team} className="grid grid-cols-[44px_1fr] items-baseline gap-x-4 border-t border-line py-5 md:grid-cols-[110px_1fr_auto] md:gap-x-8 md:py-6">
            <span className={`font-bold leading-none tracking-[-0.04em] ${["text-[56px] text-sky md:text-[104px]", "text-[44px] text-sky/75 md:text-[76px]", "text-[36px] text-sky/55 md:text-[56px]"][i]}`}>{i + 1}</span>
            <span className="min-w-0 break-words text-[clamp(22px,3vw,38px)] font-bold tracking-[-0.02em]">{team}</span>
            <span className="col-start-2 text-[16px] tabular-nums text-mist md:col-start-3 md:text-[19px]">{t("home.day.sum", { sum: PODIUM.prizes[i].toLocaleString(locale()) })}</span>
          </li>
        ))}
      </ol>
      <ul className="mt-12 max-w-[880px] border-t-2 border-ink">
        {others.map((r) => (
          <li key={r.id} className="grid gap-x-6 border-b border-line py-3.5 text-[16px] sm:grid-cols-[1.1fr_1fr_1.2fr]">
            <span className="font-semibold">{REGION[r.city] ? t(`home.region.${REGION[r.city]}`) : r.city}</span>
            <span className="text-mist">{date(r.date)}</span>
            <span className="text-mist">{r.venue}</span>
          </li>
        ))}
      </ul>
      <a href={sectionLink("hackathons", "hackathons")} className={`${outline} mt-8`}>
        <Stable k="home.day.allRounds" />
      </a>
    </Page>
  );
}

/* where the rounds took place: a map with the names on it */
export function Places() {
  const { t, tp } = useLang();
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
  // the names that would fall on each other in the narrow valley stand aside
  const shift: Record<string, [number, number]> = { tashkent: [-6, -20], namangan: [-10, -26], andijan: [26, 30], fergana: [-20, 40], syrdarya: [-58, -18], jizzakh: [-34, 34], samarkand: [-10, 34], surkhandarya: [6, 34], bukhara: [0, 34], kashkadarya: [0, 34], karakalpakstan: [0, 36] };
  return (
    <Page id="map" lane={0.968}>
      <Title k="home.day.map" time="19:00" lane={0.968} />
      <div className="mt-10 grid items-center gap-10 md:mt-12 lg:grid-cols-[1.8fr_1fr] lg:gap-16">
        <svg viewBox={UZ_VIEWBOX} role="group" aria-label={t("home.about.citiesTitle")} className="h-auto w-full overflow-visible" onMouseLeave={() => setOn(null)}>
          {UZ_REGIONS.map((r) => {
            const has = !!count[r.key];
            return (
              <path
                key={r.key}
                d={r.d}
                tabIndex={0}
                role="button"
                aria-pressed={on === r.key}
                aria-label={t(`home.region.${r.key}`)}
                onMouseEnter={() => setOn(r.key)}
                onFocus={() => setOn(r.key)}
                onClick={() => setOn(r.key)}
                fill={has ? "var(--color-sky)" : "var(--color-tint-2)"}
                fillOpacity={has ? (on === r.key ? 1 : Math.min(0.88, 0.5 + count[r.key] * 0.09)) : on === r.key ? 1 : 0.7}
                stroke="var(--color-paper)"
                strokeWidth={r.key === "tashkent" ? 1 : 2}
                strokeLinejoin="round"
                className="cursor-pointer outline-none transition-[fill-opacity] duration-300"
              />
            );
          })}
          {lit.map((r) => {
            const [dx, dy] = shift[r.key] ?? [0, 34];
            return (
              <g key={r.key} pointerEvents="none">
                <circle cx={r.cx} cy={r.cy} r={5.5} fill="#ffffff" stroke="var(--color-ink-solid)" strokeWidth="2.5" />
                <text x={r.cx + dx} y={r.cy + dy} textAnchor="middle" className="hidden text-[19px] font-semibold sm:block" fill="var(--color-ink)" stroke="var(--color-paper)" strokeWidth="5" paintOrder="stroke" strokeLinejoin="round">
                  {t(`home.region.${r.key}`)}
                </text>
              </g>
            );
          })}
        </svg>
        <div>
          <div className="min-h-[86px]" aria-live="polite">
            <p className="text-[22px] font-bold tracking-[-0.015em]">{on ? t(`home.region.${on}`) : t("home.day.map.hint")}</p>
            <p className="mt-1 text-[17px] text-mist">{on ? (count[on] ? tp("home.day.map.rounds", count[on], { n: count[on] }) : t("home.map.soon")) : t("home.day.map.text", { n: lit.length })}</p>
          </div>
          <dl className="mt-6 grid gap-5 border-t border-line pt-6">
            {stats.map((s) => (
              <div key={s.l}>
                <dd className="text-[clamp(30px,3.2vw,44px)] font-bold leading-none tracking-[-0.03em]">
                  <CountUp to={s.v} suffix={s.s} />
                </dd>
                <dt className="mt-1.5 text-[15px] text-mist"><Stable k={s.l} /></dt>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Page>
  );
}

/* the road ends on the square at night: the next round and partners */
export function Night() {
  useLang();
  return (
    <View id="next" name="night" className="flex min-h-[100svh] items-start" scrim="bg-gradient-to-b from-[#070d2e]/80 via-[#070d2e]/30 to-transparent">
      <div className={`${wrap} relative pb-[46vh] pt-32 max-md:pr-12 md:pt-36`}>
        <div data-block className="max-w-[620px]">
          <Title k={nextRoundOpen() ? "landing.next.title" : "landing.next.noneTitle"} time="20:30" />
          <p className="mt-6 max-w-[46ch] text-[18px] leading-relaxed"><Stable k="landing.next.noneText" /></p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={lumora.links.telegram} target="_blank" rel="noreferrer" className={light}><Stable k="landing.next.follow" /></a>
            <a href="#/partners" className={glass}><Stable k="home.nav.partners" /></a>
          </div>
        </div>
        <div aria-hidden data-way="0.5 0.98" data-time="21:00" className="absolute inset-x-0 bottom-0 top-0" />
      </div>
      <Place k="night" />
    </View>
  );
}
