import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { btn } from "../components/ui";
import { CASES } from "../content/cases";
import { lumora } from "../content/lumora";
import { UZ_REGIONS, UZ_VIEWBOX } from "../content/uzMap";
import { fmtDate, t, tp, useLang } from "../i18n";
import { onAnchor, Shot, SitePage, turnWall, useFrame, wrap } from "./Site";
import { cityText, dayText, isOpen, podiumOf, regionsOf, teamsOf, useRounds, type Round } from "./data";
import { mosaic } from "./mosaic/state";
import { Standings } from "./Rounds";

const h2 = "text-[clamp(32px,4.4vw,60px)] leading-[1.02]";
const lead = "mt-4 max-w-[52ch] text-[17px] text-mist md:text-[19px]";
export const registerLink = (h: Round) => `#/app/hackathons/${h.id}?register=1`;

export function Home({ to }: { to?: string }) {
  useLang();
  const r = useRounds();
  return (
    <SitePage to={to}>
      <Hero next={r.nextDay} loading={r.loading} />
      <Day />
      <Cases />
      <Where rounds={r.past} />
      {r.last && <Winners h={r.last} />}
      {r.last?.criteria && <Score list={r.last.criteria} />}
      <Questions />
      <End />
    </SitePage>
  );
}

/* ---------- first screen: the unfinished wall ---------- */

function Hero({ next, loading }: { next: Round[]; loading: boolean }) {
  const [photo, setPhoto] = useState(false);
  const touched = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const turn = () => {
    const b = button.current?.getBoundingClientRect();
    turnWall(b ? b.left + b.width / 2 : undefined, b ? b.top : undefined);
    setPhoto((v) => !v);
  };
  // once, soon after the wall is laid, it turns to the photo and back, so people know it can
  useEffect(() => {
    const go = () => { if (!touched.current && window.scrollY < 80) turn(); };
    const ids = [window.setTimeout(go, 5200), window.setTimeout(go, 9800)];
    return () => ids.forEach(window.clearTimeout);
  }, []);
  const open = next.filter(isOpen), h = next[0];
  return (
    <section className="relative overflow-hidden md:min-h-[100svh]">
      <div data-mosaic="wall" data-erode="left" data-pitch="132" className="absolute bottom-[-70px] left-[47%] right-[-70px] top-[20px] hidden md:block" />
      <div className={`${wrap} pointer-events-none relative flex flex-col justify-center pt-[132px] md:min-h-[100svh] md:pb-10 md:pt-[100px]`}>
        <div className="pointer-events-auto md:max-w-[47%]">
          <h1 className="text-[clamp(50px,7.1vw,104px)] leading-[0.93]">{t("site.hero.title")}</h1>
          <p className="mt-6 max-w-[40ch] text-[18px] leading-[1.5] text-ink md:text-[20px]">{t("site.hero.text")}</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href={open.length === 1 ? registerLink(open[0]) : open.length ? "#/hackathons" : "#/register"} className={btn.go}>
              {t(open.length ? "site.registerTeam" : "site.register")}
            </a>
            <a href="#/?to=day" onClick={(e) => onAnchor(e, "day")} className={btn.ghost}>
              {t("site.hero.how")} <ArrowDown size={17} aria-hidden />
            </a>
          </div>
          <p className="mt-6 min-h-[3em] max-w-[44ch] text-[16px] text-mist">
            {!loading && (h ? (
              t(open.length ? "site.next.open" : "site.next.soon", { date: dayText(h, false), cities: next.map(cityText).join(", ") })
            ) : (
              <>
                {t("site.next.none")}{" "}
                <a href={lumora.links.telegram} target="_blank" rel="noopener noreferrer" className="link">{t("site.channel")}</a>
              </>
            ))}
          </p>
        </div>
      </div>
      <div data-mosaic="wall" data-erode="top" data-pitch="84" className="relative mt-3 h-[58svh] max-h-[520px] md:hidden" />
      <div className="absolute bottom-6 right-5 flex items-center gap-3 md:right-8">
        <span aria-live="polite" className={`hidden rounded-lg bg-paper px-3 py-2 text-[14px] text-ink transition-opacity duration-300 lg:block ${photo ? "opacity-100" : "opacity-0"}`}>{photo && t("site.wall.caption")}</span>
        <button ref={button} type="button" onClick={() => { touched.current = true; turn(); }} className="min-h-11 rounded-lg bg-paper px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-lamp hover:text-ink-solid">
          {t(photo ? "site.wall.tiles" : "site.wall.photo")}
        </button>
      </div>
    </section>
  );
}

/* ---------- the day: a clock of tiles, one star is ten minutes ---------- */

const STEPS = [
  { at: 0, photo: "andijan-teams" },
  { at: 30, photo: "school21-group" },
  { at: 60, photo: "bukhara-build" },
  { at: 140, photo: "school21-hallway" },
  { at: 160, photo: "teamwork-table" },
  { at: 240, photo: "school21-pitch" },
];
const END = 300;
const clock = (m: number) => `${11 + Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, "0")}`;

function Day() {
  const list = useRef<HTMLOListElement>(null), time = useRef<HTMLSpanElement>(null);
  const [step, setStep] = useState(0);
  useFrame(() => {
    const items = list.current?.children;
    if (!items?.length) return;
    // the time is where the reader's eye is: the middle of the screen against the steps
    const eye = window.innerHeight * 0.52, tops = [...items].map((x) => x.getBoundingClientRect().top), end = items[items.length - 1].getBoundingClientRect().bottom;
    let m = 0, k = 0;
    for (let i = 0; i < STEPS.length; i++) {
      const a = tops[i], b = tops[i + 1] ?? end;
      if (eye >= a) { k = i; m = STEPS[i].at + Math.min(1, (eye - a) / (b - a)) * ((STEPS[i + 1]?.at ?? END) - STEPS[i].at); }
    }
    mosaic.minutes = m;
    const text = clock(m);
    if (time.current && time.current.textContent !== text) time.current.textContent = text;
    if (k !== step) setStep(k);
  });
  return (
    <section id="day" className={`${wrap} grid pt-[110px] md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:gap-16 md:pt-[150px]`}>
      <div>
        <div className="md:sticky md:top-[calc(50svh-min(330px,40svh))]">
          <div className="sheet">
            <h2 className={h2}>{t("site.day.title")}</h2>
            <p className={lead}>{t("site.day.lead")}</p>
          </div>
          <div data-mosaic="dial" className="relative mx-auto mt-8 aspect-square w-[min(300px,80%)] md:mx-0 md:w-[min(400px,48svh)]">
            <div className="absolute inset-0 grid place-content-center justify-items-center text-center" aria-hidden>
              <span ref={time} className="font-display text-[clamp(40px,4.6vw,66px)] font-bold leading-none tabular-nums tracking-[-0.03em]">11:00</span>
              <span className="mt-2 max-w-[12ch] text-[15px] leading-tight text-mist md:text-[16px]">{t(`site.day.${step}`)}</span>
            </div>
          </div>
        </div>
      </div>
      <ol ref={list} className="mt-14 md:mt-0">
        {STEPS.map((s, i) => (
          <li key={s.at} className="pb-16 md:pb-24">
            <Shot name={s.photo} className="aspect-[3/2] rounded-xl" />
            <div className="sheet mt-5">
            <h3 className="flex flex-wrap items-baseline gap-x-4 text-[26px] md:text-[30px]">
              <time className="tabular-nums text-accent">{clock(s.at)}</time>
              {t(`site.day.${i}`)}
            </h3>
            <p className="mt-2 max-w-[50ch] text-[17px] text-mist">{t(`site.day.${i}.t`)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- real cases with what the winners built ---------- */

const PAIRS: [round: string, team: string, photo: string][] = [
  ["r-bukhara-2026-09", "La Peace", "bukhara-build"],
  ["r-sirdaryo-2026-10", "ForkBomb", "andijan-room"],
  ["r-samarkand-2026-08", "RealCoders", "regional-winners"],
  ["r-fergana-2026-08", "Flux", "fergana-pitch"],
  ["r-tashkent-2026-08", "Synapse", "tashkent-final"],
];

function Cases() {
  const { lang } = useLang();
  const [on, setOn] = useState(0);
  const list = PAIRS.map(([id, team, photo]) => ({
    id, team, photo,
    text: CASES.find((c) => c.round === id)!,
    made: lumora.projects.find((p) => p.team === team && p.date === lumora.rounds.find((r) => r.id === id)?.date)!,
  }));
  return (
    <section className="pt-[60px] md:pt-[90px]">
      <div data-mosaic="frieze" data-pitch="72" className="h-[144px]" />
      <div className="sheet mt-8 pb-8 pt-8 md:mt-10 md:pt-10">
       <div className={wrap}>
        <h2 className={h2}>{t("site.cases.title")}</h2>
        <p className={lead}>{t("site.cases.lead")}</p>
        <ul className="mt-10 border-t border-line md:mt-14">
          {list.map((c, i) => {
            const open = on === i;
            return (
              <li key={c.id} className="border-b border-line">
                <h3>
                  <button type="button" aria-expanded={open} aria-controls={`case-${i}`} onClick={() => setOn(open ? -1 : i)} className={`grid w-full gap-1 py-6 text-left font-display font-bold transition-colors md:grid-cols-[200px_1fr] md:gap-8 md:py-7 ${open ? "text-ink" : "text-ink hover:text-accent"}`}>
                    <span className="font-body text-[16px] font-medium tracking-normal text-mist md:pt-1.5">{t(`home.region.${c.text.region}`)}</span>
                    <span className="max-w-[34ch] text-[23px] leading-[1.16] tracking-[-0.02em] md:text-[32px]">{c.text.text[lang]}</span>
                  </button>
                </h3>
                <div id={`case-${i}`} className="fold" data-open={open}>
                  <div {...(open ? {} : { inert: "" })}>
                    <div className="grid gap-6 pb-10 md:grid-cols-[200px_1fr_1fr] md:gap-8">
                      <div className="hidden md:block" />
                      <Shot name={c.photo} className="aspect-[3/2] rounded-xl" />
                      <div className="self-end">
                        <p className="text-[15px] text-mist">{t("site.cases.won", { team: c.team })}</p>
                        <p className="mt-1 font-display text-[26px] font-bold leading-tight tracking-[-0.02em]">{c.made.project}</p>
                        <p className="mt-3 max-w-[46ch] text-[17px]">{c.made.summary[lang]}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
       </div>
      </div>
    </section>
  );
}

/* ---------- the country in tiles ---------- */

function Where({ rounds }: { rounds: Round[] }) {
  const [at, setAt] = useState(-1);
  const count = useMemo(() => UZ_REGIONS.map((_, i) => rounds.filter((h) => regionsOf(h).includes(i)).length), [rounds]);
  useEffect(() => {
    mosaic.rounds = count;
  }, [count]);
  useEffect(() => {
    mosaic.region = at;
    return () => void (mosaic.region = -1);
  }, [at]);
  const order = UZ_REGIONS.map((r, i) => ({ r, i, n: count[i] })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  const here = at >= 0 ? UZ_REGIONS[at] : null;
  return (
    <section className={`${wrap} pt-[110px] md:pt-[170px]`} onPointerLeave={() => setAt(-1)}>
      <div className="sheet grid gap-4 md:grid-cols-[1fr_1.1fr] md:items-end md:gap-8">
        <h2 className={h2}>{t("site.map.title")}</h2>
        <p className="max-w-[46ch] text-[17px] text-mist md:text-[18px]">{rounds.length > 0 && t("site.map.lead", { n: rounds.length })}</p>
      </div>
      <div className="mt-6 grid gap-8 md:mt-10 lg:grid-cols-[minmax(0,1fr)_270px]">
        <div data-mosaic="map" className="relative w-full" style={{ aspectRatio: "1024 / 678" }}>
          <svg viewBox={UZ_VIEWBOX} className="absolute inset-0 h-full w-full" aria-hidden>
            {UZ_REGIONS.map((r, i) => (
              <path key={r.key} d={r.d} fill="transparent" onPointerEnter={() => setAt(i)} onClick={() => setAt(i)} />
            ))}
          </svg>
          <p className={`pointer-events-none absolute right-0 top-0 text-right transition-opacity ${here ? "opacity-100" : "opacity-0"}`} aria-live="polite">
            {here && (
              <>
                <span className="block font-display text-[24px] font-bold leading-none tracking-[-0.02em] md:text-[34px]">{t(`home.region.${here.key}`)}</span>
                <span className="mt-1.5 block text-[15px] text-mist md:text-[16px]">{count[at] ? tp("site.map.count", count[at]) : t("site.map.none")}</span>
              </>
            )}
          </p>
        </div>
        <div className="self-end">
          <ul className="grid grid-cols-2 gap-x-6 lg:grid-cols-1">
            {order.map(({ r, i, n }) => (
              <li key={r.key}>
                <button type="button" aria-pressed={at === i} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)} className={`flex min-h-11 w-full items-center justify-between gap-3 border-b border-line text-left text-[16px] transition-colors lg:min-h-9 ${at === i ? "font-semibold text-accent" : ""}`}>
                  {t(`home.region.${r.key}`)} <span className="tabular-nums text-mist">{n}</span>
                </button>
              </li>
            ))}
          </ul>
          <a href="#/hackathons" className="link mt-5 inline-flex min-h-11 items-center">{t("site.map.all")}</a>
        </div>
      </div>
    </section>
  );
}

/* ---------- winners on columns of tiles ---------- */

function Winners({ h }: { h: Round }) {
  const names = podiumOf(h), prize = (n: number) => h.places.find((p) => p.place === n)?.prize ?? "";
  // the same proportions as layPodium: three columns three tiles wide, 0.9 of a tile between them
  const cols = [{ n: 2, x: 1.5, q: 4 / 6 }, { n: 1, x: 5.4, q: 1 }, { n: 3, x: 9.3, q: 3 / 6 }];
  return (
    <section className={`${wrap} pt-[110px] md:pt-[170px]`}>
      <div className="sheet">
        <h2 className={h2}>{t("site.win.title")}</h2>
        <p className={lead}>
          {t("site.win.lead", { city: cityText(h), date: dayText(h) })} {teamsOf(h) > 0 && t("site.win.teams", { n: teamsOf(h) })}
        </p>
      </div>
      <ol className="sr-only">{names.map((n, i) => <li key={n}>{n}, {prize(i + 1)}</li>)}</ol>
      <div aria-hidden className="mx-auto mt-6 w-full max-w-[760px] pt-[110px]">
        <div data-mosaic="podium" className="relative" style={{ aspectRatio: "10.8 / 6" }}>
          {cols.map((c) => names[c.n - 1] && (
            <div key={c.n} className="absolute w-[34%] -translate-x-1/2 px-1 text-center" style={{ left: `${(c.x / 10.8) * 100}%`, bottom: `calc(${c.q * 100}% + 14px)` }}>
              <p className="break-words font-display text-[clamp(17px,2.7vw,34px)] font-bold leading-[1.05] tracking-[-0.02em]">{names[c.n - 1]}</p>
              <p className="mt-1 text-[13px] text-mist md:text-[16px]">{prize(c.n) || t("site.round.placeN", { n: c.n })}</p>
            </div>
          ))}
        </div>
      </div>
      {(h.standings?.length ?? 0) > 3 && (
        <details className="sheet mx-auto mt-12 max-w-[760px]">
          <summary className="link inline-flex min-h-11 cursor-pointer items-center">{t("site.win.all")}</summary>
          <Standings h={h} />
        </details>
      )}
    </section>
  );
}

/* ---------- the jury's points, one star is one point ---------- */

function Score({ list }: { list: { key: string; max: number }[] }) {
  const all = list.reduce((s, c) => s + c.max, 0);
  return (
    <section className="sheet mt-[70px] pt-[40px] md:mt-[110px] md:pt-[60px]">
     <div className={`${wrap} grid gap-10 md:grid-cols-[1fr_1.5fr] md:gap-16`}>
      <div>
        <h2 className={h2}>{t("site.score.title")}</h2>
        <p className={lead}>{t("site.score.lead", { n: all })}</p>
      </div>
      <dl>
        {[...list].sort((a, b) => b.max - a.max).map((c) => (
          <div key={c.key} className="@container border-b border-line py-4 first:pt-0">
            <div className="flex items-baseline justify-between gap-4 text-[18px] md:text-[20px]">
              <dt className="font-medium">{t(`site.crit.${c.key}`)}</dt>
              <dd className="shrink-0 tabular-nums text-mist">{t("site.score.points", { n: c.max })}</dd>
            </div>
            <span aria-hidden className="stars mt-2.5" style={{ ["--n" as string]: c.max }} data-top={c.max === Math.max(...list.map((x) => x.max)) || undefined} />
          </div>
        ))}
      </dl>
     </div>
    </section>
  );
}

/* ---------- questions and the finished wall ---------- */

function Questions() {
  return (
    <section id="faq" className="sheet pb-[70px] pt-[110px] md:pb-[90px] md:pt-[170px]">
     <div className={`${wrap} grid gap-10 md:grid-cols-[1fr_1.5fr] md:gap-16`}>
      <h2 className={h2}>{t("site.faq.title")}</h2>
      <dl className="grid gap-x-10 gap-y-9 sm:grid-cols-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i}>
            <dt className="text-[19px] font-semibold leading-snug">{t(`site.faq.${i}.q`)}</dt>
            <dd className="mt-2 text-[16px] text-mist">{t(`site.faq.${i}.a`)}</dd>
          </div>
        ))}
      </dl>
     </div>
    </section>
  );
}

function End() {
  return (
    <section className="pt-[50px] md:pt-[80px]">
      <div className="sheet mx-auto w-fit px-5 pb-6 text-center">
        <h2 className="text-[clamp(38px,6vw,84px)] leading-[0.98]">{t("site.end.title")}</h2>
        <p className="mx-auto mt-5 max-w-[46ch] text-[17px] text-mist md:text-[19px]">{t("site.end.text")}</p>
        <a href="#/register" className={`${btn.go} mt-7`}>{t("site.register")}</a>
      </div>
      <div data-mosaic="wall" data-erode="top" data-pitch="118" className="h-[70svh] max-h-[620px]" />
    </section>
  );
}

export const shortDate = (h: Round) => fmtDate(`${h.start.slice(0, 10)}T12:00`, { day: "numeric", month: "long" });
