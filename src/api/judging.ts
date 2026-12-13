import { supabase } from "./supabase";
import { apiError } from "./index";
import { t } from "../i18n";

/* Judging and event numbers (supabase/migrations/0009). Every call is a database function that
   checks who may use it: teams send their project links, judges score, organizers see the
   scoreboard and the numbers. */

export type ProjectLink = { label: string; url: string };
export type Submission = { links: ProjectLink[]; note: string; sentAt: string | null; closed: boolean };
export type Criterion = { key: string; max: number };
export type JudgeLink = { id: string; label: string; token: string; hackathonId: string | null; used: boolean; usedAt: string | null; revoked: boolean; scores: number };
/** a project sent through the #/submit link (supabase/migrations/0031, 0032) */
export type TeamProject = {
  description: string;
  projectUrl: string;
  slidesUrl: string;
  slidesPath: string;
  slidesName: string;
  by: string;
  createdAt: string;
  updatedAt: string;
};

/** a team name for comparing: lower case, letters and digits only (norm_name in migration 0034) */
export function normName(s: string): string {
  return (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/** when several projects were sent under one team name: which send each one is (1 = first),
    how many there are and whether it is the newest. Keyed by the item's id. */
export type SendInfo = { n: number; of: number; latest: boolean };
export function sendOrder<T>(items: T[], id: (x: T) => string, name: (x: T) => string, sentAt: (x: T) => string): Map<string, SendInfo> {
  const groups = new Map<string, T[]>();
  for (const x of items) {
    const k = normName(name(x));
    groups.set(k, [...(groups.get(k) ?? []), x]);
  }
  const out = new Map<string, SendInfo>();
  for (const g of groups.values()) {
    const sorted = [...g].sort((a, b) => sentAt(a).localeCompare(sentAt(b)));
    sorted.forEach((x, i) => out.set(id(x), { n: i + 1, of: sorted.length, latest: i === sorted.length - 1 }));
  }
  return out;
}

/** "Newest send", "First send", "2nd send"... for a team name sent more than once */
export function sendLabel(s: SendInfo | undefined): string | null {
  if (!s || s.of < 2) return null;
  if (s.latest) return t("admin.judge.sendLatest", { n: s.n, of: s.of });
  return s.n === 1 ? t("admin.judge.sendFirst", { of: s.of }) : t("admin.judge.sendNth", { n: s.n, of: s.of });
}
export type JudgeEvent = { id: string; title: string; city: string; start: string; teams: number };
/** the event a judging or projects screen opens on: the one in the address, else today's (Tashkent
    first: the main round, the owner asked for it), else the next one, else the latest */
export function pickEvent(list: JudgeEvent[], initial?: string): JudgeEvent {
  const today = new Date().toISOString().slice(0, 10);
  const main = (e: JudgeEvent) => /tashkent|toshkent|ташкент/i.test(`${e.id} ${e.city}`);
  const on = list.filter((e) => e.start.slice(0, 10) === today);
  const next = list.filter((e) => e.start.slice(0, 10) > today);
  return (
    list.find((e) => e.id === initial) ??
    on.find(main) ??
    on[0] ??
    next.find((e) => main(e) && e.start.slice(0, 10) === next[0].start.slice(0, 10)) ??
    next[0] ??
    list[list.length - 1]
  );
}

export type TeamCard = {
  id: string;
  name: string;
  track: string;
  people: number;
  arrived: number;
  confirmed: boolean;
  links: ProjectLink[];
  note: string;
  sentAt: string | null;
  projects: TeamProject[];
};

/** every web link of a team: those sent from the team page and those of projects sent through the link */
export function teamLinks(team: Pick<TeamCard, "links" | "projects">): ProjectLink[] {
  const out = [...team.links];
  for (const p of team.projects ?? []) {
    if (p.projectUrl) out.push({ label: t("admin.judge.project"), url: p.projectUrl });
    if (p.slidesUrl) out.push({ label: t("admin.judge.slides"), url: p.slidesUrl });
  }
  return out;
}
export type MyScore = { vals: Record<string, number>; total: number; comment: string };
export type JudgeBoard = { title: string; city: string; criteria: Criterion[]; onlyArrived: boolean; onlyProjects?: boolean; teams: (TeamCard & { mine: MyScore | null })[] };
export type Scoreboard = {
  criteria: Criterion[];
  judges: { id: string; name: string }[];
  teams: (TeamCard & { scores: Record<string, { total: number; vals: Record<string, number>; comment: string }>; avg: number | null; judged: number })[];
};
export type EventStats = {
  id: string;
  title: string;
  city: string;
  start: string;
  status: string;
  teams: number;
  people: number;
  confirmed: number;
  teamsConfirmed: number;
  passes: number;
  arrived: number;
  teamsArrived: number;
  submitted: number;
  scored: number;
};

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw apiError(error.message);
  return data as T;
}

export const judging = {
  /** a team's links, for its members (null when the person is not in the team) */
  submission: (teamId: string) => call<Submission | null>("team_submission", { tid: teamId }),
  submit: (teamId: string, links: ProjectLink[], note: string) => call<void>("team_submit", { tid: teamId, links, note }),

  events: () => call<JudgeEvent[]>("judge_events"),
  board: (hid: string) => call<JudgeBoard>("judge_board", { hid }),
  score: (teamId: string, vals: Record<string, number>, comment: string) => call<void>("judge_score", { tid: teamId, vals, comment }),

  scoreboard: (hid: string) => call<Scoreboard>("ev_scoreboard", { hid }),
  /** numbers of one event, or of all events */
  stats: (hid: string | null = null) => call<EventStats[]>("ev_stats", { hid }),
  setFlag: (hid: string, flag: "submitClosed" | "judgingClosed", val: boolean) => call<void>("ev_set_flag", { hid, flag, val }),
  /** judge links (#/judge/<token>, migration 0035), admins only */
  links: () => call<JudgeLink[]>("adm_judge_links"),
  createLink: (hid: string, label: string) => call<{ id: string; label: string; token: string }>("adm_judge_link_create", { hid, lbl: label }),
  revokeLink: (id: string) => call<void>("adm_judge_link_revoke", { lid: id }),
};
