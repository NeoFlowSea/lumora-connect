import { ArrowLeft, BarChart3, Download, Trophy } from "lucide-react";
import { api } from "../api";
import { judging, teamLinks, type EventStats, type Scoreboard } from "../api/judging";
import { useAction, useApi } from "../api/hooks";
import type { Result } from "../api/types";
import { Card, Empty, ErrorNote, Skeleton, Spinner } from "../components/form";
import { Pill, btn, useToast } from "../components/ui";
import { cityLabel, fmtDate, locale, t, useLang } from "../i18n";
import { criterionLabel } from "./Judging";

/* #/admin/results: the numbers of every event (registered, confirmed, passes, arrived, links sent,
   teams scored). #/admin/results/<id>: the scoreboard of one event, each judge's total and the
   average; places 1-3 can be set from it (the bot then sends the results), project links and
   judging can be closed. Database side: supabase/migrations/0009 (ev_stats, ev_scoreboard). */

const day = (start: string) => (start ? fmtDate(`${start.slice(0, 10)}T12:00`, { day: "numeric", month: "short", year: "numeric" }) : "");
const n = (v: number) => v.toLocaleString(locale());

export function Results({ id }: { id?: string }) {
  useLang();
  return id ? <EventBoard id={id} /> : <AllStats />;
}

function AllStats() {
  const stats = useApi(() => judging.stats(null), []);
  // past rounds from before the platform have no teams here: show only events with data or still to come
  const list = (stats.data ?? []).filter((e) => e.teams > 0 || (e.status !== "finished" && e.status !== "cancelled"));
  const upcoming = list.filter((e) => e.status !== "finished" && e.status !== "cancelled");
  const sum = (k: keyof EventStats) => upcoming.reduce((s, e) => s + (e[k] as number), 0);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="flex items-center gap-2 text-[clamp(22px,3vw,30px)]">
          <BarChart3 size={24} aria-hidden className="text-sky" /> {t("admin.results.title")}
        </h1>
        <p className="mt-1 max-w-[66ch] text-[14px] text-mist">{t("admin.results.lead")}</p>
      </div>
      {stats.loading && !stats.data ? (
        <Skeleton rows={3} className="h-24" />
      ) : stats.error ? (
        <ErrorNote>{stats.error}</ErrorNote>
      ) : !list.length ? (
        <Empty icon={<BarChart3 size={20} />} title={t("admin.results.none")} text={t("admin.results.noneText")} />
      ) : (
        <>
          {upcoming.length > 1 && (
            <Card>
              <h2 className="text-[16px]">{t("admin.results.together")}</h2>
              <Numbers people={sum("people")} teams={sum("teams")} confirmed={sum("confirmed")} passes={sum("passes")} arrived={sum("arrived")} teamsArrived={sum("teamsArrived")} />
            </Card>
          )}
          <ul className="grid gap-3">
            {list.map((e) => (
              <li key={e.id}>
                <Card className="!p-4 md:!p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="break-words text-[18px]">
                        {e.title}
                        {e.city && <span className="font-normal text-mist"> · {cityLabel(e.city)}</span>}
                      </h2>
                      <p className="mt-0.5 text-[13px] text-mist">{day(e.start)}</p>
                    </div>
                    <a href={`#/admin/results/${e.id}`} className={btn.ghost}>
                      <Trophy size={15} aria-hidden /> {t("admin.results.scores")}
                    </a>
                  </div>
                  <Numbers people={e.people} teams={e.teams} confirmed={e.confirmed} passes={e.passes} arrived={e.arrived} teamsArrived={e.teamsArrived} />
                  <p className="mt-3 text-[13px] text-mist">{t("admin.results.judgingLine", { sent: e.submitted, scored: e.scored, teams: e.teams })}</p>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** registered -> confirmed -> pass -> arrived, as big numbers */
function Numbers(p: { people: number; teams: number; confirmed: number; passes: number; arrived: number; teamsArrived: number }) {
  const cells = [
    { v: p.people, k: "admin.results.registered", sub: t("admin.results.teamsN", { n: n(p.teams) }) },
    { v: p.confirmed, k: "admin.results.confirmed" },
    { v: p.passes, k: "admin.results.passes" },
    { v: p.arrived, k: "admin.results.arrived", sub: t("admin.results.teamsN", { n: n(p.teamsArrived) }) },
  ];
  return (
    <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cells.map((c) => (
        <div key={c.k} className="rounded-lg bg-tint px-3 py-3">
          <dt className="text-[12px] text-mist">{t(c.k)}</dt>
          <dd className="mt-1 text-[26px] font-bold leading-none tabular-nums">{n(c.v)}</dd>
          {c.sub && <dd className="mt-1 text-[12px] text-mist">{c.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

function EventBoard({ id }: { id: string }) {
  const toast = useToast();
  const board = useApi(() => judging.scoreboard(id), [id]);
  const stats = useApi(() => judging.stats(id), [id]);
  const event = useApi(() => api.hackathons.get(id), [id]);
  const e = stats.data?.[0];
  const h = event.data;
  const flags = { submitClosed: !!h?.submitClosed, judgingClosed: !!h?.judgingClosed };

  const flag = useAction(async (name: "submitClosed" | "judgingClosed", val: boolean) => {
    await judging.setFlag(id, name, val);
    event.reload();
    return true;
  });
  const places = useAction(async () => {
    const ranked = (board.data?.teams ?? []).filter((x) => x.avg !== null).slice(0, 3);
    // keep the nominations already set, replace the places
    const keep = (h?.results ?? []).filter((r) => !r.key.startsWith("place:"));
    const results: Result[] = [...ranked.map((x, i) => ({ key: `place:${i + 1}`, teamId: x.id })), ...keep];
    await api.hackathons.setResults(id, results);
    event.reload();
    return true;
  });

  function csv(b: Scoreboard) {
    const head = ["#", "team", "people", "arrived", ...b.judges.map((j) => j.name), "average", "links"];
    const rows = b.teams.map((x, i) => [i + 1, x.name, x.people, x.arrived, ...b.judges.map((j) => x.scores[j.id]?.total ?? ""), x.avg ?? "", teamLinks(x).map((l) => l.url).join(" ")]);
    const text = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `lumora-scores-${id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const placeOf = (teamId: string) => {
    const r = (h?.results ?? []).find((x) => x.teamId === teamId && x.key.startsWith("place:"));
    return r ? Number(r.key.split(":")[1]) : null;
  };

  return (
    <div className="grid gap-6">
      <a href="#/admin/results" className="inline-flex min-h-11 w-fit items-center gap-1.5 text-[14px] font-semibold text-sky hover:underline">
        <ArrowLeft size={16} aria-hidden /> {t("admin.results.back")}
      </a>
      <div>
        <h1 className="break-words text-[clamp(22px,3vw,30px)]">
          {e?.title ?? h?.title ?? ""}
          {e?.city && <span className="font-normal text-mist"> · {cityLabel(e.city)}</span>}
        </h1>
        {e && <p className="mt-1 text-[14px] text-mist">{day(e.start)}</p>}
      </div>
      {e && (
        <Card>
          <Numbers people={e.people} teams={e.teams} confirmed={e.confirmed} passes={e.passes} arrived={e.arrived} teamsArrived={e.teamsArrived} />
        </Card>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[17px]">
            <Trophy size={17} aria-hidden /> {t("admin.results.board")}
          </h2>
          {board.data && board.data.teams.length > 0 && (
            <button type="button" onClick={() => csv(board.data as Scoreboard)} className={btn.ghost}>
              <Download size={15} aria-hidden /> CSV
            </button>
          )}
        </div>
        <p className="mt-1 text-[13px] text-mist">{t("admin.results.boardLead")}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" disabled={flag.pending || !h} onClick={() => flag.run("submitClosed", !flags.submitClosed)} className={btn.ghost}>
            {flags.submitClosed ? t("admin.results.openLinks") : t("admin.results.closeLinks")}
          </button>
          <button type="button" disabled={flag.pending || !h} onClick={() => flag.run("judgingClosed", !flags.judgingClosed)} className={btn.ghost}>
            {flags.judgingClosed ? t("admin.results.openJudging") : t("admin.results.closeJudging")}
          </button>
        </div>
        <ErrorNote>{flag.error}</ErrorNote>

        {board.loading && !board.data ? (
          <div className="mt-4">
            <Skeleton rows={3} className="h-10" />
          </div>
        ) : board.error ? (
          <ErrorNote>{board.error}</ErrorNote>
        ) : !board.data?.teams.length ? (
          <p className="mt-4 text-[14px] text-mist">{t("admin.results.noTeams")}</p>
        ) : (
          <>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-[14px]">
                <thead>
                  <tr className="border-b border-line text-left text-[12px] text-mist">
                    <th className="py-2 pr-3 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">{t("admin.results.team")}</th>
                    {board.data.judges.map((j) => (
                      <th key={j.id} className="py-2 pr-3 text-right font-medium">
                        {j.name}
                      </th>
                    ))}
                    <th className="py-2 pr-3 text-right font-medium">{t("admin.results.avg")}</th>
                    <th className="py-2 font-medium">{t("admin.results.place")}</th>
                  </tr>
                </thead>
                <tbody>
                  {board.data.teams.map((x, i) => (
                    <tr key={x.id} className="border-b border-line align-top">
                      <td className="py-2.5 pr-3 tabular-nums text-mist">{i + 1}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold">{x.name}</div>
                        <div className="text-[12px] text-mist">
                          {t("admin.judge.people", { n: x.people, here: x.arrived })}
                          {teamLinks(x).length > 0 && <> · {teamLinks(x).map((l, k) => (
                            <a key={k} href={l.url} target="_blank" rel="noopener noreferrer" className="text-sky hover:underline">
                              {k > 0 ? ", " : ""}
                              {l.label || "link"}
                            </a>
                          ))}</>}
                        </div>
                      </td>
                      {board.data!.judges.map((j) => {
                        const s = x.scores[j.id];
                        return (
                          <td key={j.id} className="py-2.5 pr-3 text-right tabular-nums" title={s ? Object.entries(s.vals).map(([k, v]) => `${criterionLabel(k)}: ${v}`).join("\n") + (s.comment ? `\n\n${s.comment}` : "") : ""}>
                            {s ? s.total : <span className="text-mist">—</span>}
                          </td>
                        );
                      })}
                      <td className="py-2.5 pr-3 text-right font-bold tabular-nums">{x.avg ?? "—"}</td>
                      <td className="py-2.5">{placeOf(x.id) ? <Pill tone="good">{t("admin.results.placeN", { n: placeOf(x.id)! })}</Pill> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-5 grid gap-2 border-t border-line pt-4">
              <p className="text-[13px] text-mist">{t("admin.results.placesLead")}</p>
              <button
                type="button"
                disabled={places.pending || !h || !board.data.teams.some((x) => x.avg !== null)}
                onClick={async () => {
                  if (!window.confirm(t("admin.results.placesAsk"))) return;
                  if (await places.run()) toast(t("admin.results.placesDone"));
                }}
                className={`${btn.primary} w-fit disabled:opacity-60`}
              >
                {places.pending && <Spinner />} {t("admin.results.setPlaces")}
              </button>
              <ErrorNote>{places.error}</ErrorNote>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
