import type { FormEntry } from "../api/forms";

/* ------------------------------------------------------------------ the member list

   People typed the member list by hand, in many shapes:
     1. Name, +998..., @user          (numbered, one line each)
     1.Name / +998... / @user         (numbered, spread over lines)
     Name +998... @user               (one per line)
     Name / +998... / @user / Name2   (not numbered, spread over lines)
   This reads them into name, phone and Telegram as well as it can; the raw text is always shown too. */

export type Member = { name: string; phone: string; tg: string };

const PHONE = /(\+?\s?998[\d\s\-()]{8,16}\d|\b\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b)/g;
const TG = /(?:@|t\.me\/)([A-Za-z0-9_]{3,32})/g;
const NUMBERED = /^\s*\d{1,2}\s*(?:[.)\-]|_{2,})[\s_]*/;
const EMPTY = /^(none|no|yo'?q|нет|-+|—|n\/a|\.+)$/i;

export const normTg = (s: string) => s.replace(/\s+/g, "").replace(/^https?:\/\/t\.me\//i, "").replace(/^@+/, "").toLowerCase();

function only(line: string): "phone" | "tg" | null {
  const rest = line.replace(PHONE, "").replace(TG, "").replace(/[\s,;:.\-–—|/]+/g, "");
  if (rest) return null;
  if (line.match(TG)) return "tg";
  if (line.match(PHONE)) return "phone";
  return null;
}

function member(text: string): Member | null {
  const phones = [...text.matchAll(PHONE)].map((m) => m[0].replace(/[^\d+]/g, ""));
  const tgs = [...text.matchAll(TG)].map((m) => m[1]);
  const name = text
    .replace(PHONE, " ")
    .replace(TG, " ")
    .replace(NUMBERED, "")
    .replace(/\(?\s*(team\s*)?lead(er)?\s*\)?|--+|tim\s*lid|тимлид/gi, " ")
    .replace(/\(\s*(me|no username)?\s*\)|\b(full\s*name|telegram(\s*user(name)?)?|phone(\s*number)?|tel)\s*:?/gi, " ")
    .replace(/\s+and\s*$/i, "")
    .replace(/[,;|]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—.:]+|[\s\-–—.:]+$/g, "")
    .trim();
  if (!name && !phones.length && !tgs.length) return null;
  return { name, phone: phones[0] ?? "", tg: tgs[0] ?? "" };
}

export function parseMembers(raw: string): Member[] {
  const text = raw.trim();
  if (!text || EMPTY.test(text)) return [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const numbered = lines.some((l) => NUMBERED.test(l) && !only(l));
  const chunks: string[] = [];
  for (const l of lines) {
    if (numbered) {
      // a new member starts at each numbered line; other lines belong to the one above
      if (NUMBERED.test(l) && !only(l)) chunks.push(l);
      else if (chunks.length) chunks[chunks.length - 1] += ` ${l}`;
      else chunks.push(l);
    } else {
      // a line with only a phone or only a username belongs to the person above
      const kind = only(l);
      if (kind && chunks.length) {
        const last = chunks[chunks.length - 1];
        const has = kind === "tg" ? last.match(TG) : last.match(PHONE);
        if (!has) {
          chunks[chunks.length - 1] += ` ${l}`;
          continue;
        }
      }
      chunks.push(l);
    }
  }
  // "Name1, Name2, Name3" on one line with nothing else
  if (chunks.length === 1 && !chunks[0].match(PHONE) && !chunks[0].match(TG) && chunks[0].includes(",")) {
    return chunks[0].split(",").map((x) => member(x)).filter((m): m is Member => !!m && !!m.name);
  }
  return chunks.map(member).filter((m): m is Member => !!m);
}

/** where the lead is in the member list (by Telegram first, then by a shared word of the name), or -1 */
export function leadIndex(e: Pick<FormEntry, "leadTg" | "leadName">, members: Member[]): number {
  const tg = normTg(e.leadTg);
  const byTg = tg ? members.findIndex((m) => normTg(m.tg) === tg) : -1;
  if (byTg >= 0) return byTg;
  const words = e.leadName.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  return members.findIndex((m) => m.name.toLowerCase().split(/\s+/).some((w) => w.length > 2 && words.includes(w)));
}

export const leadListed = (e: Pick<FormEntry, "leadTg" | "leadName">, members: Member[]) => leadIndex(e, members) >= 0;

/** how many people one answer brings: the listed members, plus the lead if not listed */
export function peopleIn(e: Pick<FormEntry, "leadTg" | "leadName" | "membersRaw">): number {
  const ms = parseMembers(e.membersRaw);
  return ms.length + (leadListed(e, ms) ? 0 : 1);
}

/** Uzbek numbers as "+998 90 807 09 17"; the +998 is added when people left it out. Anything else stays as typed. */
export function formatPhone(raw: string): string {
  const d = raw.replace(/\D/g, "");
  const rest = d.length === 12 && d.startsWith("998") ? d.slice(3) : d.length === 9 ? d : null;
  if (!rest) return raw.trim();
  return `+998 ${rest.slice(0, 2)} ${rest.slice(2, 5)} ${rest.slice(5, 7)} ${rest.slice(7, 9)}`;
}
