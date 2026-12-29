import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { btn } from "../components/ui";
import { lumora, photo } from "../content/lumora";
import { CASES } from "../content/cases";
import { UZ_REGIONS } from "../content/uzMap";
import { locale, t, useLang } from "../i18n";
import { SitePage, wrap } from "./Site";
import { cameOf, cityText, dayText, isOpen, podiumOf, regionsOf, teamsOf, useRounds, type Round } from "./data";
import { mosaic } from "./mosaic/state";
import { registerLink, shortDate } from "./Home";

const big = "text-[clamp(44px,6.6vw,96px)] leading-[0.95]";

/* #/hackathons: what is coming and every past hackathon, by year */
export function RoundsPage({ to }: { to?: string }) {
  useLang();
  const { next, past, loading } = useRounds();
  const [at, setAt] = useState<Round | null>(null);
  useEffect(() => {
    mosaic.rounds = UZ_REGIONS.map((_, i) => past.filter((h) => regionsOf(h).includes(i)).length);
  }, [past]);
  useEffect(() => {
    mosaic.region = at ? (regionsOf(at)[0] ?? -1) : -1;
    return () => void (mosaic.region = -1);
  }, [at]);
  const years = [...new Set(past.map((h) => h.start.slice(0, 4)))];
  return (
    <SitePage to={to}>
      <section className={`${wrap} grid items-center gap-8 pt-[136px] md:grid-cols-[1fr_1.05fr] md:pt-[128px]`}>
        <div>
          <h1 className={big}>{t("site.rounds.title")}</h1>
          <p className="mt-5 max-w-[42ch] text-[18px] text-mist md:text-[19px]">{t("site.rounds.lead")}</p>
        </div>
        <div data-mosaic="map" className="w-full" style={{ aspectRatio: "1024 / 678" }} />
      </section>

      <section id="next" className={`${wrap} mt-14 md:mt-20`}>
        <h2 className="text-[30px] md:text-[38px]">{t("site.rounds.next")}</h2>
        {next.length ? (
          <ul className="mt-5 border-t-2 border-ink">{next.map((h) => <Line key={h.id} h={h} onAt={setAt} />)}</ul>
        ) : (
          !loading && (
            <p className="mt-3 max-w-[56ch] text-[17px] text-mist">
              {t("site.rounds.none")} <a href={lumora.links.telegram} target="_blank" rel="noopener noreferrer" className="link">{t("site.channel")}</a>
            </p>
          )
        )}
      </section>

      <section className={`${wrap} pb-24 pt-14 md:pb-32 md:pt-20`} onPointerLeave={() => setAt(null)}>
        {years.map((y) => (
          <div key={y} className="mb-14 last:mb-0">
            <h2 className="text-[30px] md:text-[38px]">{t("site.rounds.year", { y })}</h2>
            <ul className="mt-5 border-t-2 border-ink">{past.filter((h) => h.start.startsWith(y)).map((h) => <Line key={h.id} h={h} onAt={setAt} />)}</ul>
          </div>
        ))}
      </section>
    </SitePage>
  );
}

function Line({ h, onAt }: { h: Round; onAt: (h: Round) => void }) {
  const won = podiumOf(h)[0], over = h.status === "finished";
  return (
    <li className="border-b border-line">
      <a href={`#/hackathons/${h.id}`} onPointerEnter={() => onAt(h)} onFocus={() => onAt(h)} className="group grid gap-x-8 gap-y-1 py-4 md:grid-cols-[170px_1fr_minmax(0,300px)] md:items-baseline md:py-5">
        <span className="text-[16px] text-mist">{shortDate(h)}</span>
        <span>
          <span className="font-display text-[24px] font-bold leading-tight tracking-[-0.02em] group-hover:text-accent md:text-[28px]">{cityText(h)}</span>
          {h.venue && <span className="block text-[15px] text-mist md:ml-3 md:inline">{h.venue}</span>}
        </span>
        <span className="text-[16px]">{over ? (won ? t("site.rounds.winner", { team: won }) : <span className="text-mist">{t("site.rounds.unpublished")}</span>) : t(isOpen(h) ? "site.round.open" : "site.rounds.next")}</span>
      </a>
    </li>
  );
}

export function Standings({ h }: { h: Round }) {
  const n = (v: number) => v.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <>
      <table className="mt-3 w-full text-left text-[16px]">
        <thead className="text-[14px] text-mist">
          <tr className="border-b-2 border-ink">
            <th className="w-16 py-2 font-medium">{t("site.round.place")}</th>
            <th className="py-2 font-medium">{t("site.round.team")}</th>
            <th className="py-2 text-right font-medium">{t("site.round.score")}</th>
          </tr>
        </thead>
        <tbody>
          {h.standings!.map((s, i) => (
            <tr key={s.team + i} className="border-b border-line">
              <td className="py-2.5 tabular-nums">{s.place}</td>
              <td className={`break-words py-2.5 ${s.place <= 3 ? "font-semibold" : ""}`}>{s.team}</td>
              <td className="py-2.5 text-right tabular-nums text-mist">{s.score === null ? t("site.round.jury") : n(s.score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {h.standings!.some((s) => s.score === null) && <p className="mt-3 max-w-[64ch] text-[14px] text-mist">{t("site.round.resultsNote")}</p>}
    </>
  );
}

/* #/hackathons/:id: everything about one hackathon, open to everyone */
export function RoundPage({ id }: { id: string }) {
  const { lang } = useLang();
  const { all, loading } = useRounds();
  const h = all.find((x) => x.id === id);
  if (!h)
    return (
      <SitePage>
        <section className={`${wrap} min-h-[70svh] pt-[170px]`}>
          {!loading && (
            <>
              <h1 className={big}>{t("site.round.missing")}</h1>
              <p className="mt-5 text-[18px] text-mist">{t("site.round.missingText")}</p>
              <a href="#/hackathons" className={`${btn.ghost} mt-7`}>{t("site.round.back")}</a>
            </>
          )}
        </section>
      </SitePage>
    );
  const over = h.status === "finished", names = podiumOf(h), open = isOpen(h);
  const brief = CASES.find((c) => c.round === h.id)?.text[lang] || h.caseBrief;
  const prizes = h.places.filter((p) => p.prize);
  const facts: [string, string][] = [
    [t("site.round.when"), `${dayText(h)}${h.agenda.length ? `, ${h.start.slice(11, 16)}–${h.end.slice(11, 16)}` : ""}`],
    [t("site.round.where"), [cityText(h), h.venue].filter(Boolean).join(", ")],
    ...(over
      ? ([[t("site.round.came"), cameOf(h) ? String(cameOf(h)) : ""], [t("site.round.teams"), teamsOf(h) ? String(teamsOf(h)) : ""]] as [string, string][])
      : ([[t("site.round.team"), h.teamMin === h.teamMax ? t("site.round.team1", { a: h.teamMin }) : t("site.round.teamN", { a: h.teamMin, b: h.teamMax })], [t("site.round.until"), h.regClose ? `${dayText({ ...h, start: h.regClose })}, ${h.regClose.slice(11, 16)}` : ""]] as [string, string][])),
    [t("site.round.partners"), h.sponsors.join(", ")],
  ];
  const head = "text-[28px] md:text-[36px]";
  return (
    <SitePage>
      <div data-mosaic="frieze" data-pitch="72" className="mt-[97px] h-[108px] md:h-[144px] lg:mt-[69px]" />
      <article className={`${wrap} pb-24 pt-8 md:pb-32`}>
        <a href="#/hackathons" className="inline-flex min-h-11 items-center gap-2 text-[16px] font-medium text-mist hover:text-ink">
          <ArrowLeft size={17} aria-hidden /> {t("site.round.back")}
        </a>
        <h1 className={`${big} mt-3 max-w-[16ch]`}>{cityText(h)}</h1>
        <p className="mt-4 text-[19px] text-mist">
          {dayText(h)}. {t(over ? "site.round.over" : h.status === "cancelled" ? "site.round.cancelled" : open ? "site.round.open" : "site.round.closed")}.
        </p>
        {open && <a href={registerLink(h)} className={`${btn.go} mt-6`}>{t("site.registerTeam")}</a>}

        <div className="mt-12 grid gap-14 md:mt-16 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-20">
          <div className="grid content-start gap-14">
            {h.photo && <img src={photo(h.photo)} alt={lumora.photos[h.photo] ?? ""} className="aspect-[3/2] w-full rounded-xl object-cover" />}
            {brief && (
              <section>
                <h2 className={head}>{t("site.round.case")}</h2>
                <p className="mt-3 max-w-[56ch] text-[19px]">{brief}</p>
              </section>
            )}
            {over && (
              <section>
                <h2 className={head}>{t("site.round.results")}</h2>
                {(h.standings?.length ?? 0) > 0 ? (
                  <Standings h={h} />
                ) : names.length ? (
                  <ol className="mt-4 border-t-2 border-ink">
                    {names.map((n, i) => (
                      <li key={n} className="flex items-baseline gap-5 border-b border-line py-3">
                        <span className="w-20 shrink-0 text-[16px] text-mist">{t("site.round.placeN", { n: i + 1 })}</span>
                        <span className="font-display text-[22px] font-bold tracking-[-0.02em]">{n}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-3 text-[17px] text-mist">{t("site.round.noResults")}</p>
                )}
              </section>
            )}
          </div>
          <div className="grid content-start gap-12">
            <dl>
              {facts.filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="border-b border-line py-3 first:pt-0">
                  <dt className="text-[15px] text-mist">{k}</dt>
                  <dd className="text-[18px] font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            {prizes.length > 0 && (
              <section>
                <h2 className="text-[24px]">{t("site.round.prizes")}</h2>
                <dl className="mt-2">
                  {prizes.map((p) => (
                    <div key={p.place} className="flex justify-between gap-4 border-b border-line py-3 text-[17px]">
                      <dt className="text-mist">{t("site.round.placeN", { n: p.place })}</dt>
                      <dd className="text-right font-medium">{p.prize}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {h.agenda.length > 0 && (
              <section>
                <h2 className="text-[24px]">{t("site.round.programme")}</h2>
                <ol className="mt-2">
                  {h.agenda.map((a, i) => (
                    <li key={i} className="flex gap-5 border-b border-line py-3 text-[17px]">
                      <time className="w-12 shrink-0 tabular-nums text-mist">{a.time}</time>
                      {AGENDA[a.title] === undefined ? a.title : t(`site.day.${AGENDA[a.title]}`)}
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        </div>
      </article>
    </SitePage>
  );
}

/** the usual programme is stored in English; these lines have translations */
const AGENDA: Record<string, number | undefined> = {
  "Registration and check-in": 0,
  "Opening ceremony and the case": 1,
  "Teamwork, session 1": 2,
  "Coffee break": 3,
  "Teamwork, session 2: solution and pitch": 4,
  "Final pitches, results and awards": 5,
};
