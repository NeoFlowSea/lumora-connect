import { useSyncExternalStore } from "react";
import { common } from "./dict/common";
import { landing } from "./dict/landing";
import { auth } from "./dict/auth";
import { profile } from "./dict/profile";
import { jobs } from "./dict/jobs";
import { app } from "./dict/app";
import { api } from "./dict/api";
import { home } from "./dict/home";

/* Three interface languages. Every screen reads its strings through t("area.key").
   Dictionaries live in src/i18n/dict/<area>.ts, one file per area, each with en, ru and uz.
   English is the fallback: a key missing in ru or uz shows the English text, and a key
   missing everywhere shows the key itself, so gaps are easy to spot. */

export type Lang = "en" | "ru" | "uz";
export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: "uz", label: "O'zbekcha", short: "UZ" },
  { code: "ru", label: "Русский", short: "RU" },
  { code: "en", label: "English", short: "EN" },
];

type Dict = Record<string, string>;
type Area = { en: Dict; ru: Dict; uz: Dict };

const areas: Record<string, Area> = { common, landing, home, auth, profile, jobs, app, api };

/** areas that load with their own screens (admin, legal) register themselves here */
export function registerArea(name: string, area: Area) {
  areas[name] = area;
}

const KEY = "lumora-lang";
const listeners = new Set<() => void>();

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "en" || saved === "ru" || saved === "uz") return saved;
  } catch {
    /* ignore */
  }
  // Uzbek for everyone who has not picked a language yet; the switch in the header changes it
  return "uz";
}

let current: Lang = detect();
document.documentElement.lang = current;

/** true once the person has picked a language (the first-visit chooser shows until then) */
export function langChosen(): boolean {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return true; // no storage: never ask on every page
  }
}

export function getLang(): Lang {
  return current;
}

export function setLang(l: Lang) {
  current = l;
  document.documentElement.lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn());
}

/** "en-GB" style locale for dates and numbers */
/* Browsers write Uzbek dates badly ("2026 M12 6"), so Uzbek dates are built here:
   "6-dekabr 2026-yil", "6-dek 2026", "6-dekabr, 10:00". Russian and English use the browser. */
const UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const UZ_SHORT = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];
const UZ_DAYS = ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"];

/** a date with day, month, year and time as asked, in the current language */
export function fmtDate(value: Date | string | number, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  if (current !== "uz") return d.toLocaleString(locale(), o);
  const pad = (n: number) => String(n).padStart(2, "0");
  const long = o.month === "long";
  const month = o.month ? (long ? UZ_MONTHS : UZ_SHORT)[d.getMonth()] : "";
  let out = o.day && month ? `${d.getDate()}-${month}` : month || (o.day ? String(d.getDate()) : "");
  if (o.year) out = out ? `${out} ${d.getFullYear()}${long ? "-yil" : ""}` : `${d.getFullYear()}-yil`;
  if (o.weekday) out = `${UZ_DAYS[d.getDay()]}, ${out}`;
  if (o.hour) out = `${out ? `${out}, ` : ""}${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return out;
}

/** day, month, year and time: for full timestamps in tooltips */
export const FULL_DATE: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" };

export function locale(l: Lang = current): string {
  return l === "ru" ? "ru-RU" : l === "uz" ? "uz-Latn-UZ" : "en-GB";
}

/**
 * Translate "area.key". Variables: t("jobs.left", { n: 3 }) fills {n}.
 * Plurals: keys ending in "_one" / "_few" / "_many" / "_other" are picked by tp().
 */
export function t(key: string, vars?: Record<string, string | number>, l: Lang = current): string {
  const dot = key.indexOf(".");
  const area = areas[key.slice(0, dot)];
  const k = key.slice(dot + 1);
  let s = area?.[l]?.[k] ?? area?.en?.[k] ?? key;
  if (vars) for (const [name, v] of Object.entries(vars)) s = s.split(`{${name}}`).join(String(v));
  return s;
}

/** a city name ("Tashkent") in the current language, from home.city.<name>; the name itself otherwise */
export function cityLabel(name: string): string {
  const k = `home.city.${name}`;
  const v = t(k);
  return v === k ? name : v;
}

/** label for a track id such as "Data & AI"; the id itself is kept in data */
export function trackLabel(name: string): string {
  const k = `common.track.${name}`;
  const v = t(k);
  return v === k ? name : v;
}

/** plural-aware translate: tp("app.teams", 5) looks up app.teams_one / _few / _many / _other */
export function tp(key: string, n: number, vars?: Record<string, string | number>): string {
  const rule = new Intl.PluralRules(locale()).select(n);
  const dot = key.indexOf(".");
  const area = areas[key.slice(0, dot)];
  const base = key.slice(dot + 1);
  const pick = (l: Lang) => area?.[l]?.[`${base}_${rule}`] ?? area?.[l]?.[`${base}_other`];
  return fill(pick(current) ?? pick("en") ?? key, { n, ...vars });
}

function fill(s: string, vars: Record<string, string | number>) {
  for (const [name, v] of Object.entries(vars)) s = s.split(`{${name}}`).join(String(v));
  return s;
}

/** Re-render on language change. Returns the same t, tp and the current language. */
export function useLang() {
  const lang = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
  );
  return { lang, setLang, t, tp };
}
