import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, FolderGit2, Gavel, Link2, Plus, Presentation, Search, Users } from "lucide-react";
import { judging, normName, pickEvent, sendLabel, sendOrder, type Criterion, type JudgeBoard, type JudgeLink, type SendInfo, type TeamProject } from "../api/judging";
import { projects as projectsApi } from "../api/projects";
import { useAction, useApi, useSession } from "../api/hooks";
import type { AdminProfile } from "../api/types";
import { Card, Empty, ErrorNote, Input, Select, Skeleton, Spinner, Textarea } from "../components/form";
import { Pill, btn, useToast } from "../components/ui";
import { lumora } from "../content/lumora";
import { cityLabel, fmtDate, getLang, t, useLang } from "../i18n";

/* #/admin/judging: the judges' screen. A judge picks the event, sees the teams (those marked at
   the entrance, or every team while nobody is marked yet; with projects sent through the link, those
   projects in the organizers' order, with a search box and a mark on repeated sends), opens a team's project links and gives
   points on each criterion with a comment. The list refreshes by itself every 20 seconds.
   Database side: supabase/migrations/0009 (judge_events, judge_board, judge_score). */

const REFRESH_MS = 20000;

/** the name of a criterion: the usual hackathon criteria (admin.judge.crit.*, migration 0034),
    the same list on the site (lumora.judging), or the key itself; admin.judge.crit.* also names the
    four questions of rounds before 13 Dec 2026 (problem, tech, edge, money) for old scores */
export function criterionLabel(key: string): string {
  const k = `admin.judge.crit.${key}`;
  const s = t(k);
  if (s !== k) return s;
  const q = lumora.judging.find((j) => j.key === key)?.q;
  return q ? q[getLang()] : key;
}

/** what a judge looks at for a criterion, or null */
function criterionHint(key: string): string | null {
  const k = `admin.judge.critHint.${key}`;
  const s = t(k);
  return s === k ? null : s;
}

/** the teams of the event's published list (Projects → team order) that have not sent a project,
    by name as in teamOrder (aliases after "|"), plus sent names that are not on the list */
export function NotSent({ hid, sent }: { hid: string; sent: string[] }) {
  const order = useApi(() => projectsApi.teamOrder(hid), [hid]);
  const list = order.data ?? [];
  if (!list.length) return null;
  const sentNorm = new Set(sent.map(normName).filter(Boolean));
  const aliases = (entry: string) => entry.split("|").map(normName).filter(Boolean);
  const missing = list.map((entry, i) => ({ n: i + 1, name: entry.split("|")[0].trim(), hit: aliases(entry).some((a) => sentNorm.has(a)) })).filter((x) => !x.hit);
  const known = new Set(list.flatMap(aliases));
  const extra = [...new Set(sent.filter((s) => normName(s) && !known.has(normName(s))))];
  return (
    <details open className="rounded-xl border border-line bg-surface p-4">
      <summary className="min-h-11 cursor-pointer content-center text-[15px] font-semibold text-ink">
        {t("admin.notSent.title")} <span className="font-normal text-mist">· {t("admin.notSent.count", { n: missing.length, total: list.length })}</span>
      </summary>
      {missing.length ? (
        <ol className="mt-2 grid gap-1 text-[14px] text-ink sm:grid-cols-2">
          {missing.map((x) => (
            <li key={x.n}>
              <span className="inline-block w-7 tabular-nums text-mist">{x.n}.</span>
              {x.name}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-2 text-[14px] text-mist">{t("admin.notSent.none")}</p>
      )}
      {extra.length > 0 && <p className="mt-3 text-[13px] text-mist">{t("admin.notSent.extra", { names: extra.join(", ") })}</p>}
      <p className="mt-2 text-[13px] text-mist">{t("admin.notSent.hint")}</p>
    </details>
  );
}

/** a search box over team names */
export function TeamSearch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative max-w-[460px]">
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist" aria-hidden />
      <Input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={t("admin.judge.search")} aria-label={t("admin.judge.search")} className="pl-9" />
    </div>
  );
}

/** a send's place among projects sent under one team name, with its time */
export function SendLine({ info, at }: { info: SendInfo | undefined; at: string }) {
  const label = sendLabel(info);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[12px] text-mist">
      {label && <Pill tone={info?.latest ? "good" : "line"}>{label}</Pill>}
      {t("admin.judge.sentAt", { date: fmtDate(at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}
    </span>
  );
}

export function Judging({ initial }: { initial?: string }) {
  useLang();
  const me = useSession();
  const isAdmin = me?.kind === "admin" && !["judge", "revoked", "volunteer"].includes((me as AdminProfile).level);
  const events = useApi(() => judging.events(), []);
  const [hid, setHid] = useState("");
  useEffect(() => {
    if (!hid && events.data?.length) {
      setHid(pickEvent(events.data, initial).id);
    }
  }, [events.data, hid]);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="flex items-center gap-2 text-[clamp(22px,3vw,30px)]">
          <Gavel size={24} aria-hidden className="text-sky" /> {t("admin.judge.title")}
        </h1>
        <p className="mt-1 max-w-[66ch] text-[14px] text-mist">{t("admin.judge.lead")}</p>
      </div>
      {isAdmin && <JudgeLinks hid={hid} />}
      {events.loading && !events.data ? (
        <Skeleton rows={2} className="h-24" />
      ) : events.error ? (
        <ErrorNote>{events.error}</ErrorNote>
      ) : !events.data?.length ? (
        <Empty icon={<Gavel size={20} />} title={t("admin.judge.noEvents")} text={t("admin.judge.noEventsText")} />
      ) : (
        <>
          {events.data.length > 1 && (
            <div className="max-w-[460px]">
              <Select
                aria-label={t("admin.judge.event")}
                value={hid}
                onChange={(e) => setHid(e.target.value)}
                options={events.data.map((e) => ({
                  value: e.id,
                  label: [e.title, e.city ? cityLabel(e.city) : "", e.start ? fmtDate(`${e.start.slice(0, 10)}T12:00`, { day: "numeric", month: "short" }) : ""].filter(Boolean).join(" · "),
                }))}
              />
            </div>
          )}
          {hid && <Board key={hid} hid={hid} />}
        </>
      )}
    </div>
  );
}

/* links for judges (admins only): open without registration as "Judge N", copy, turn off, add */
function JudgeLinks({ hid }: { hid: string }) {
  const list = useApi(() => judging.links(), []);
  const toast = useToast();
  const [label, setLabel] = useState("");
  const add = useAction(async () => {
    await judging.createLink(hid, label);
    setLabel("");
    list.reload();
  });
  const off = useAction(async (l: JudgeLink) => {
    if (!window.confirm(t("admin.judgeLinks.offConfirm", { name: l.label }))) return;
    await judging.revokeLink(l.id);
    list.reload();
  });
  const url = (l: JudgeLink) => `${window.location.origin}${window.location.pathname}#/judge/${l.token}${l.hackathonId ? `/${l.hackathonId}` : ""}`;
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast(t("admin.projects.copied"));
    } catch {
      /* the link is on screen to select by hand */
    }
  }
  const items = list.data ?? [];
  const active = items.filter((l) => !l.revoked);
  return (
    <details className="rounded-xl border border-line bg-surface p-4">
      <summary className="min-h-11 cursor-pointer content-center text-[15px] font-semibold text-ink">
        <Link2 size={16} className="mr-1.5 inline text-sky" aria-hidden />
        {t("admin.judgeLinks.title")} <span className="font-normal text-mist">· {active.length}</span>
      </summary>
      <p className="mt-2 text-[13px] text-mist">{t("admin.judgeLinks.lead")}</p>
      <ErrorNote>{list.error ?? off.error}</ErrorNote>
      {active.length > 1 && (
        <button type="button" onClick={() => copy(active.map((l) => `${l.label}: ${url(l)}`).join("\n"))} className={`${btn.ghost} mt-3`}>
          <Copy size={16} aria-hidden /> {t("admin.judgeLinks.copyAll")}
        </button>
      )}
      <ul className="mt-3 grid gap-2">
        {items.map((l) => (
          <li key={l.id} className={`rounded-lg border border-line p-3 ${l.revoked ? "opacity-60" : ""}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ink">{l.label}</span>
              {l.revoked ? (
                <Pill tone="line">{t("admin.judgeLinks.off")}</Pill>
              ) : l.used ? (
                <Pill tone="good">{t("admin.judgeLinks.used", { n: l.scores })}</Pill>
              ) : (
                <Pill tone="tint">{t("admin.judgeLinks.unused")}</Pill>
              )}
            </div>
            {!l.revoked && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 select-all break-all rounded-lg bg-paper px-3 py-2 text-[12px] text-ink">{url(l)}</code>
                <button type="button" onClick={() => copy(url(l))} className={btn.ghost}>
                  <Copy size={16} aria-hidden /> {t("admin.projects.copy")}
                </button>
                <button type="button" onClick={() => off.run(l)} disabled={off.pending} className={btn.ghost}>
                  {t("admin.judgeLinks.turnOff")}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add.run();
        }}
      >
        <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder={t("admin.judgeLinks.labelPh")} aria-label={t("admin.judgeLinks.labelPh")} className="max-w-[260px]" />
        <button type="submit" disabled={add.pending} className={btn.ghost}>
          {add.pending ? <Spinner /> : <Plus size={16} aria-hidden />} {t("admin.judgeLinks.add")}
        </button>
      </form>
      <ErrorNote>{add.error}</ErrorNote>
    </details>
  );
}

function Board({ hid }: { hid: string }) {
  const board = useApi(() => judging.board(hid), [hid]);
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const { reload } = board;
  // new teams appear as they are marked at the entrance
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) reload();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [reload]);

  if (board.loading && !board.data) return <Skeleton rows={3} className="h-20" />;
  if (board.error && !board.data) return <ErrorNote>{board.error}</ErrorNote>;
  const b = board.data as JudgeBoard;
  const done = b.teams.filter((x) => x.mine).length;
  const sentAt = (x: JudgeBoard["teams"][number]) => x.projects?.[0]?.createdAt ?? x.sentAt ?? "";
  const sends = sendOrder(b.teams, (x) => x.id, (x) => x.name, sentAt);
  const needle = normName(q);
  const shown = needle ? b.teams.filter((x) => normName(x.name).includes(needle)) : b.teams;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] text-mist">{b.onlyProjects ? t("admin.judge.onlyProjects") : b.onlyArrived ? t("admin.judge.onlyArrived") : t("admin.judge.allTeams")}</p>
        <Pill tone={done === b.teams.length && done > 0 ? "good" : "tint"}>{t("admin.judge.progress", { n: done, total: b.teams.length })}</Pill>
      </div>
      {b.onlyProjects && <NotSent hid={hid} sent={b.teams.filter((x) => x.projects?.length || x.sentAt).map((x) => x.name)} />}
      {b.teams.length > 0 && <TeamSearch value={q} onChange={setQ} />}
      {!b.teams.length ? (
        <Empty icon={<Users size={20} />} title={t("admin.judge.noTeams")} text={t("admin.judge.noTeamsText")} />
      ) : !shown.length ? (
        <p className="text-[14px] text-mist">{t("admin.judge.nothingFound")}</p>
      ) : (
        <ul className="grid gap-3">
          {shown.map((team) => (
            <li key={team.id}>
              <Card className="!p-4 md:!p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="break-words text-[18px]">{team.name}</h2>
                    {team.projects?.length || team.sentAt ? (
                      <div className="mt-1">
                        <SendLine info={sends.get(team.id)} at={sentAt(team)} />
                      </div>
                    ) : (
                      <p className="mt-0.5 text-[13px] text-mist">{t("admin.judge.people", { n: team.people, here: team.arrived })}</p>
                    )}
                  </div>
                  {team.mine ? (
                    <Pill tone="good">
                      <Check size={13} aria-hidden /> {t("admin.judge.scored", { total: team.mine.total })}
                    </Pill>
                  ) : (
                    <Pill tone="line">{t("admin.judge.notScored")}</Pill>
                  )}
                </div>
                {team.projects?.map((p, i) => <SentProject key={i} p={p} />)}
                {team.links.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {team.links.map((l, i) => (
                      <li key={i}>
                        <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-semibold text-sky hover:border-sky md:min-h-9">
                          {l.label || new URL(l.url).hostname} <ExternalLink size={13} aria-hidden />
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : !team.projects?.length ? (
                  <p className="mt-3 text-[13px] text-mist">{t("admin.judge.noLinks")}</p>
                ) : null}
                {team.note && <p className="mt-2 whitespace-pre-line text-[14px]">{team.note}</p>}
                {open === team.id ? (
                  <ScoreForm
                    teamId={team.id}
                    criteria={b.criteria}
                    initial={team.mine}
                    onDone={() => {
                      setOpen(null);
                      board.reload();
                    }}
                  />
                ) : (
                  <button type="button" onClick={() => setOpen(team.id)} className={`${team.mine ? btn.ghost : btn.primary} mt-4`}>
                    {team.mine ? t("admin.judge.change") : t("admin.judge.score")}
                  </button>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* a project the team lead sent through the link: description, project link, presentation */
function SentProject({ p }: { p: TeamProject }) {
  const open = useAction(async () => {
    const url = await projectsApi.fileLink(p.slidesPath);
    window.open(url, "_blank", "noopener");
  });
  const chip = "inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-semibold text-sky hover:border-sky md:min-h-9";
  return (
    <div className="mt-3 rounded-lg bg-paper px-3 py-3">
      {p.description && <p className="whitespace-pre-line text-[14px] leading-relaxed">{p.description}</p>}
      <div className={`${p.description ? "mt-2.5" : ""} flex flex-wrap gap-2`}>
        <a href={p.projectUrl} target="_blank" rel="noopener noreferrer" className={chip}>
          <FolderGit2 size={14} aria-hidden /> {t("admin.judge.project")} <ExternalLink size={13} aria-hidden />
        </a>
        {p.slidesPath && (
          <button type="button" onClick={() => open.run()} disabled={open.pending} className={chip}>
            {open.pending ? <Spinner /> : <Presentation size={14} aria-hidden />} {t("admin.judge.slides")}
          </button>
        )}
        {p.slidesUrl && (
          <a href={p.slidesUrl} target="_blank" rel="noopener noreferrer" className={chip}>
            <Presentation size={14} aria-hidden /> {p.slidesPath ? t("admin.judge.slidesLink") : t("admin.judge.slides")} <ExternalLink size={13} aria-hidden />
          </a>
        )}
        {!p.slidesPath && !p.slidesUrl && (
          <span className="inline-flex min-h-11 items-center text-[13px] text-mist md:min-h-9">{t("admin.judge.noSlides")}</span>
        )}
      </div>
      <ErrorNote>{open.error}</ErrorNote>
      {p.by && <p className="mt-2 text-[12px] text-mist">{t("admin.judge.sentBy", { name: p.by })}</p>}
    </div>
  );
}

function ScoreForm({ teamId, criteria, initial, onDone }: { teamId: string; criteria: Criterion[]; initial: { vals: Record<string, number>; comment: string } | null; onDone: () => void }) {
  const toast = useToast();
  const [vals, setVals] = useState<Record<string, number>>(initial?.vals ?? {});
  const [comment, setComment] = useState(initial?.comment ?? "");
  const save = useAction(async () => {
    await judging.score(teamId, vals, comment);
    return true;
  });
  const missing = criteria.some((c) => vals[c.key] === undefined);
  const total = criteria.reduce((s, c) => s + (vals[c.key] ?? 0), 0);

  return (
    <form
      className="mt-4 grid gap-5 border-t border-line pt-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await save.run()) {
          toast(t("admin.judge.saved"));
          onDone();
        }
      }}
    >
      {criteria.map((c) => (
        <fieldset key={c.key}>
          <legend className="text-[15px] font-semibold">
            {criterionLabel(c.key)} <span className="font-normal text-mist">· {t("admin.judge.critMax", { n: c.max })}</span>
          </legend>
          {criterionHint(c.key) && <p className="mt-0.5 text-[13px] text-mist">{criterionHint(c.key)}</p>}
          <div className="mt-2 grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap">
            {Array.from({ length: c.max }, (_, i) => i + 1).map((v) => {
              const on = vals[c.key] === v;
              return (
                <button
                  key={v}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setVals((x) => ({ ...x, [c.key]: v }))}
                  className={`grid h-11 min-w-11 place-items-center rounded-lg border text-[15px] font-semibold tabular-nums transition-colors ${on ? "border-accent bg-accent text-on-accent" : "border-line hover:border-sky"}`}
                >
                  {v}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      <label className="grid gap-1.5">
        <span className="text-[14px] font-semibold">{t("admin.judge.comment")}</span>
        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={1000} placeholder={t("admin.judge.commentHint")} />
      </label>
      <ErrorNote>{save.error}</ErrorNote>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={save.pending || missing} className={`${btn.primary} disabled:opacity-60`}>
          {save.pending && <Spinner />} {t("admin.judge.save", { total })}
        </button>
        <button type="button" onClick={onDone} className={btn.ghost}>
          {t("admin.judge.cancel")}
        </button>
        {missing && <span className="text-[13px] text-mist">{t("admin.judge.fillAll")}</span>}
      </div>
    </form>
  );
}
