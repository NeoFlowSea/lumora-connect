import { supabase } from "./supabase";
import { apiError } from "./index";
import { t } from "../i18n";

/* Judging and event numbers (supabase/migrations/0009). Every call is a database function that
   checks who may use it: teams send their project links, judges score, organizers see the
   scoreboard and the numbers. */

export type ProjectLink = { label: string; url: string };
export type Submission = { links: ProjectLink[]; note: string; sentAt: string | null; closed: boolean };
export type Criterion = { key: string; max: number };
/** a project sent through the #/submit link (supabase/migrations/0031, 0032) */
export type TeamProject = {
  description: string;
  projectUrl: string;
  slidesUrl: string;
  slidesPath: string;
  slidesName: string;
  by: string;
  updatedAt: string;
};
export type JudgeEvent = { id: string; title: string; city: string; start: string; teams: number };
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
};
