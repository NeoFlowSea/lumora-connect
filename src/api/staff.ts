import { supabase } from "./supabase";
import { reload } from "./db";
import { apiError } from "./index";
import type { AdminLevel } from "./types";

/* Staff tools: the check-in desk (volunteers and admins), bot broadcast and survey, system status
   (admins). Everything is a database function (supabase/migrations/0008); the database checks who
   may call it. */

export type DeskMember = {
  id: string;
  name: string;
  username: string | null;
  isLead: boolean;
  confirmedAt: string | null;
  arrivedAt: string | null;
  pooledAt: string | null;
};
export type DeskTeam = { id: string; name: string; track: string; confirmedAt: string | null; mergeOk: boolean; madeAtDesk: boolean; no?: number | null; fromForm?: boolean; members: DeskMember[] };
/** a selected team sent to the desk from the form answers page (migration 0030) */
export type DeskImportTeam = { name: string; people: { name: string; tg: string; phone: string; lead: boolean }[] };
export type PoolPerson = { id: string; name: string; username: string | null; arrivedAt: string | null; teamId: string; teamName: string; note?: string };
export type DeskEvent = { id: string; title: string; city?: string; start: string; status: string };
export type SurveySummary = { people: number; q1: { avg: number | null; n: number }; q2: { avg: number | null; n: number }; q3: Record<string, number> };
export type SystemStatus = {
  users: number;
  telegram: number;
  teams: number;
  passes: number;
  outboxWaiting: number;
  outboxFailed: number;
  lastSent: string | null;
  checkedAt: string;
};
/** one account on the admin Users page (adm_people, migration 0012) */
export type PersonTeam = {
  teamId: string;
  team: string;
  eventId: string;
  event: string;
  city: string;
  start: string;
  status: string;
  lead: boolean;
  confirmed: boolean;
  arrived: boolean;
  teamConfirmed: boolean;
  pass: boolean;
};
export type Person = {
  id: string;
  kind: "talent" | "company" | "admin";
  level: AdminLevel | null;
  name: string;
  city: string;
  verified: boolean;
  badges: number;
  email: string | null;
  via: "google" | "telegram" | "email";
  tg: string | null;
  tgLinked: boolean;
  /** made with the old Telegram sign-in: nobody can sign in to it any more */
  oldSignIn?: boolean;
  /** names of other accounts with the same Telegram */
  sameTg?: string[];
  channelOkAt: string | null;
  createdAt: string;
  lastSignIn: string | null;
  teams: PersonTeam[];
};
/** who uses the bot and the chats it is in (adm_bot_stats, migration 0020) */
export type BotStats = {
  people: number;
  week: number;
  today: number;
  linked: number;
  blocked?: number;
  langs: Record<string, number>;
  chats: { title: string; username: string | null; type: string; status: string; at: string }[];
};
/** one person the bot knows (adm_bot_people, migration 0021) */
export type BotPerson = {
  username: string | null;
  name: string;
  lang: string | null;
  firstAt: string;
  lastAt: string;
  blockedAt: string | null;
  account: string | null;
  accountId: string | null;
  teams: number;
};
export type BotHealth = { bot: string; webhook: { set: boolean; pending: number; lastError: string | null } | string; channel: string; queueSent?: number };

async function call<T>(fn: string, args?: Record<string, unknown>, refresh = false): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw apiError(error.message);
  if (refresh) await reload();
  return data as T;
}

export const staff = {
  events: () => call<DeskEvent[]>("desk_events"),
  search: (hid: string, q: string) => call<DeskTeam[]>("desk_search", { hid, q }),
  arrive: (ids: string[], here: boolean) => call<void>("desk_arrive", { ids, here }),
  pool: (ids: string[], pooled: boolean) => call<void>("desk_pool", { ids, pooled }),
  poolList: (hid: string) => call<PoolPerson[]>("desk_pool_list", { hid }),
  makeTeam: (hid: string, ids: string[], name: string) => call<string>("desk_make_team", { hid, ids, team_name: name }, true),
  move: (ids: string[], tid: string) => call<void>("desk_move", { ids, tid }, true),
  /** what a person in the merge group is good at, written by the desk (migration 0018) */
  note: (id: string, note: string) => call<void>("desk_note", { mid: id, note }),
  /** the desk shows only these teams, in this order (admins; migration 0030) */
  deskImport: (hid: string, list: DeskImportTeam[]) => call<{ teams: number; used: number; made: number; moved: number }>("adm_desk_import", { hid, list }, true),

  broadcast: (hid: string, audience: "all" | "confirmed" | "leads" | "arrived", text: string) => call<number>("ev_broadcast", { hid, audience, msg: text }),
  survey: (hid: string) => call<number>("ev_survey", { hid }, true),
  surveySummary: (hid: string) => call<SurveySummary>("survey_summary", { hid }),

  status: () => call<SystemStatus>("adm_status"),
  botStats: () => call<BotStats>("adm_bot_stats"),
  botPeople: () => call<BotPerson[]>("adm_bot_people"),
  async botHealth(): Promise<BotHealth | null> {
    try {
      const r = await fetch("https://ijynoxlgcpsckrepbyhw.supabase.co/functions/v1/tg-bot", { method: "GET" });
      return r.ok ? ((await r.json()) as BotHealth) : null;
    } catch {
      return null;
    }
  },

  /** every account with sign-in method, Telegram and teams (admins) */
  people: () => call<Person[]>("adm_people"),
  /** a volunteer, judge or admin becomes a participant again (super admins only) */
  demote: (userId: string) => call<void>("adm_demote", { uid: userId }, true),

  /** take a team out of its event (super admins only); with notify the bot tells its members they did not pass. Returns messages queued. */
  // msg only when there is one, so the call also matches the two-argument function from migration 0011
  removeTeam: (teamId: string, notify: boolean, msg: string | null = null) =>
    call<number>("adm_team_remove", msg ? { tid: teamId, notify, msg } : { tid: teamId, notify }, true),
  /** a message to one person through the bot (super admins only) */
  message: (userId: string, msg: string) => call<void>("adm_message", { uid: userId, msg }),

  /** make a person an admin, moderator, volunteer or judge (super admins only) */
  promote: (userId: string, level: AdminLevel) => call<void>("adm_promote_id", { target: userId, new_level: level }, true),
};
