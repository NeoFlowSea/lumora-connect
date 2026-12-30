import { useMemo } from "react";
import { api, localNow } from "../api";
import { useApi } from "../api/hooks";
import type { Hackathon } from "../api/types";
import { lumora } from "../content/lumora";
import { UZ_REGIONS } from "../content/uzMap";
import { cityLabel, fmtDate } from "../i18n";

/* The hackathons on the site come from the database, the same rows the admin edits: publish an event or its
   results there and the site shows them. src/content/lumora.ts only adds what the database does not have. */

export type Criterion = { key: string; max: number };
export type Round = Hackathon & { criteria?: Criterion[] };

const REGION: Record<string, string> = {
  Tashkent: "tashkent", Fergana: "fergana", Samarkand: "samarkand", Namangan: "namangan", Jizzakh: "jizzakh", Nukus: "karakalpakstan",
  Karshi: "kashkadarya", Qarshi: "kashkadarya", Guliston: "syrdarya", Bukhara: "bukhara", Surkhandarya: "surkhandarya", Termez: "surkhandarya",
  Andijan: "andijan", Khorezm: "khorezm", Urgench: "khorezm", Navoiy: "navoiy", Navoi: "navoiy",
};
export const citiesOf = (h: Round) => h.city.split(",").map((c) => c.trim()).filter(Boolean);
export const cityText = (h: Round) => citiesOf(h).map(cityLabel).join(", ");
/** indexes in UZ_REGIONS */
export const regionsOf = (h: Round) => [...new Set(citiesOf(h).map((c) => UZ_REGIONS.findIndex((r) => r.key === REGION[c])).filter((i) => i >= 0))];
export const dayText = (h: Round, year = true) => fmtDate(`${h.start.slice(0, 10)}T12:00`, { day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) }).replace(/\s*г\.$/, "");

const own = (id: string) => lumora.rounds.find((r) => r.id === id) as ((typeof lumora.rounds)[number] & { placeholder?: string[] }) | undefined;
/** figures and names that were only stand-ins are not shown */
export const podiumOf = (h: Round) => (own(h.id)?.placeholder?.includes("podium") ? [] : (h.podium ?? []));
export const cameOf = (h: Round) => (own(h.id)?.placeholder?.includes("participants") ? 0 : h.participants);
export const teamsOf = (h: Round) => h.standings?.length || own(h.id)?.teams || 0;

export function isOpen(h: Round) {
  const now = localNow();
  return h.status === "registration_open" && (!h.regOpen || now >= h.regOpen) && (!h.regClose || now <= h.regClose);
}

export function useRounds() {
  const q = useApi(() => api.hackathons.list() as Promise<Round[]>, []);
  return useMemo(() => {
    const all = (q.data ?? []).filter((h) => !h.demo), now = localNow();
    const next = all.filter((h) => h.status !== "finished" && h.status !== "cancelled" && h.end >= now);
    const past = all.filter((h) => h.status === "finished").sort((a, b) => b.start.localeCompare(a.start));
    const day = next[0]?.start.slice(0, 10);
    return {
      loading: q.loading || !all.length, all, next, past,
      /** the cities that hold the next hackathon on the same day */
      nextDay: next.filter((h) => h.start.slice(0, 10) === day),
      /** the last one with winners */
      last: past.find((h) => podiumOf(h).length > 0),
    };
  }, [q.data, q.loading]);
}

/** opens the event in the account with the team form */
export const registerLink = (h: Round) => `#/app/competitions/${h.id}?register=1`;
