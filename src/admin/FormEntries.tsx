import { useMemo, useState } from "react";
import { ChevronDown, ClipboardList, Copy, Download, ExternalLink, RefreshCw, Search } from "lucide-react";
import { staff } from "../api/staff";
import { forms, formatPhone, leadIndex, normTg, parseMembers, type FormEntry, type Member, type PlatformUser } from "../api/forms";
import { exportRegion } from "./formExport";
import { useApi } from "../api/hooks";
import { Card, ErrorNote, Skeleton, Spinner } from "../components/form";
import { Pill, btn, useToast } from "../components/ui";
import { cityLabel, fmtDate, locale, t, tp, useLang } from "../i18n";

/* #/admin/forms: the Google Form answers for the 13 December rounds, mirrored from the sheet into
   their own table (supabase/migrations/0023). Separate from platform accounts, teams and the bot;
   the sheet itself is only read. */

const CITIES: { id: string; city: string }[] = [
  { id: "r-tashkent-2026-12", city: "Tashkent" },
  { id: "r-namangan-2026-12", city: "Namangan" },
  { id: "r-surkhandarya-2026-12", city: "Surkhandarya" },
];
const cityOf = (e: FormEntry) => CITIES.find((c) => c.id === e.hackathonId)?.city ?? "";
const n = (v: number) => v.toLocaleString(locale());
const time = (iso: string | null) => (iso ? fmtDate(iso, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const noTeam = (e: FormEntry) => !e.teamName || /^(none|no|yo'?q|нет|-+)$/i.test(e.teamName.trim());

/** repeatOf: the newer answer that already has every person of this one (the same team sent again);
    fresh: people of this answer not counted in a newer one */
type Row = FormEntry & {
  members: Member[];
  people: number;
  repeatOf: string | null;
  fresh: number;
  /** people of this answer already on the platform; freshOn: of those, the ones counted here */
  on: number;
  freshOn: number;
  /** counted people of this answer who are also in a platform team of the same event */
  freshInTeam: number;
};
type Platform = Map<string, PlatformUser>;
/** what the platform knows about one person, by Telegram username */
const onPlatform = (platform: Platform, tg: string) => (tg ? (platform.get(normTg(tg)) ?? null) : null);

/** one person, matched across answers by Telegram username or by two words of the name */
function personKeys(p: { name: string; tg: string }): string[] {
  const keys: string[] = [];
  const tg = normTg(p.tg);
  if (tg) keys.push(`@${tg}`);
  const words = p.name
    .toLowerCase()
    .replace(/[ʻ'’`‘]/g, "")
    .replace(/\b(qizi|o?g'?li|ugli)\b/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .sort();
  if (words.length >= 2) keys.push(words.slice(0, 2).join(" "));
  return keys;
}

/** the answers with their people counted once: repeats and test answers marked (see FormEntries) */
function formRows(entries: FormEntry[], platform: Platform): Row[] {
    const list = entries.map((e) => {
      const members: Member[] = e.checkedMembers ?? parseMembers(e.membersRaw);
      return { ...e, members, people: members.length + (leadIndex(e, members) >= 0 ? 0 : 1), repeatOf: null, fresh: 0, on: 0, freshOn: 0, freshInTeam: 0 } as Row;
    });
    // newest first: the latest answer of a team counts. An older answer is left out when a newer one
    // has all its people, or is the same team (city and name) sharing at least one person: the team
    // sent its list again, maybe with people changed. Test answers count nowhere.
    const seen = new Map<string, string>(); // person key -> team of the answer that counted them
    const teams = new Map<string, Set<string>>(); // city|team -> person keys of the counted answer
    for (const r of [...list].sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""))) {
      const ppl = peopleOf(r);
      r.on = ppl.filter((p) => onPlatform(platform, p.tg)).length;
      if (r.test) continue;
      const keys = ppl.map(personKeys);
      const label = noTeam(r) ? r.leadName : r.teamName;
      const tk = noTeam(r) ? "" : `${r.hackathonId}|${r.teamName.trim().toLowerCase()}`;
      const sameTeam = tk ? teams.get(tk) : undefined;
      if (sameTeam && keys.some((ks) => ks.some((k) => sameTeam.has(k)))) {
        r.repeatOf = r.teamName.trim();
        continue;
      }
      const known = keys.map((ks) => ks.map((k) => seen.get(k)).find(Boolean) ?? null);
      r.fresh = known.filter((x) => x === null).length;
      r.freshOn = ppl.filter((p, i) => known[i] === null && onPlatform(platform, p.tg)).length;
      r.freshInTeam = ppl.filter((p, i) => known[i] === null && onPlatform(platform, p.tg)?.hid === r.hackathonId).length;
      if (r.fresh === 0) {
        r.repeatOf = known[0] ?? "";
        continue;
      }
      keys.forEach((ks) => ks.forEach((k) => !seen.has(k) && seen.set(k, label)));
      if (tk && !teams.has(tk)) teams.set(tk, new Set(keys.flat()));
    }
    return list;
}

/** per event: people counted from the Google Form, and how many of them are also in a platform team
    of that event (so the total counts them once). For the events list (owner, 12 Dec 2026). */
export function formPeopleByEvent(data: { entries: FormEntry[]; platform?: PlatformUser[] } | null | undefined): Record<string, { form: number; both: number }> {
  const platform: Platform = new Map((data?.platform ?? []).map((p) => [normTg(p.u), p]));
  const out: Record<string, { form: number; both: number }> = {};
  for (const r of formRows(data?.entries ?? [], platform)) {
    if (r.test || r.repeatOf !== null || !r.hackathonId) continue;
    const o = (out[r.hackathonId] ??= { form: 0, both: 0 });
    o.form += r.fresh;
    o.both += r.freshInTeam;
  }
  return out;
}

/** per event: the teams of the Google Form (counted answers with a team name) and their sizes */
export function formTeamsByEvent(data: { entries: FormEntry[]; platform?: PlatformUser[] } | null | undefined): Record<string, { name: string; size: number }[]> {
  const platform: Platform = new Map((data?.platform ?? []).map((p) => [normTg(p.u), p]));
  const out: Record<string, { name: string; size: number }[]> = {};
  for (const r of formRows(data?.entries ?? [], platform)) {
    if (r.test || r.repeatOf !== null || !r.hackathonId || noTeam(r)) continue;
    (out[r.hackathonId] ??= []).push({ name: r.teamName.trim(), size: r.people });
  }
  return out;
}

export function FormEntries() {
  useLang();
  const toast = useToast();
  const q = useApi(() => forms.list(), []);
  const [city, setCity] = useState<string>("all");
  const [text, setText] = useState("");
  const [team, setTeam] = useState<"all" | "team" | "solo">("all");
  const [size, setSize] = useState<Size>("all");
  const [range, setRange] = useState<Range>({ from: 2, to: 4 });
  const [order, setOrder] = useState<"new" | "old">("new");
  const [plat, setPlat] = useState<"all" | "on" | "off">("all");
  const filtered = city !== "all" || team !== "all" || size !== "all" || order !== "new" || plat !== "all" || text.trim() !== "";
  function reset() {
    setCity("all");
    setTeam("all");
    setSize("all");
    setOrder("new");
    setPlat("all");
    setText("");
  }
  const [open, setOpen] = useState<number | null>(null);
  const [sync, setSync] = useState<"idle" | "busy" | "done" | "failed">("idle");

  const platform: Platform = useMemo(() => new Map((q.data?.platform ?? []).map((p) => [normTg(p.u), p])), [q.data]);

  const rows: Row[] = useMemo(() => formRows(q.data?.entries ?? [], platform), [q.data, platform]);

  const shown = rows
    .filter((r) => city === "all" || r.hackathonId === city)
    // "with a team" hides everyone who came alone; "without" shows only them (owner, 11 Dec 2026)
    .filter((r) => team === "all" || (team === "team" ? r.people > 1 : r.people <= 1))
    .filter((r) => plat === "all" || (plat === "on" ? r.on > 0 : r.on === 0))
    .filter((r) =>
      size === "all" ? true : size === "one" ? r.people <= 1 : size === "full" ? r.people >= 4 && r.people <= 5 : r.people >= range.from && r.people <= range.to,
    )
    .filter((r) => {
      const s = text.trim().toLowerCase();
      if (!s) return true;
      return [r.teamName, r.leadName, r.leadTg, r.phone, r.membersRaw].some((x) => x.toLowerCase().includes(s));
    })
    .slice()
    .sort((a, b) => {
      const d = (a.submittedAt ?? "").localeCompare(b.submittedAt ?? "");
      return order === "old" ? d : -d;
    });

  async function refresh() {
    setSync("busy");
    try {
      const r = await forms.sync();
      if (r.status === "done") {
        setSync("done");
        toast(t("admin.forms.synced", { n: r.rows ?? 0 }));
        q.reload();
      } else setSync("failed");
    } catch {
      setSync("failed");
    }
  }

  function exportCsv() {
    const head = ["submitted", "city", "team", "has_team", "lead", "lead_telegram", "phone", "people", "member", "member_phone", "member_telegram", "experience", "motivation"];
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [head.join(",")];
    for (const r of shown) {
      const base = [r.submittedAt ?? "", cityOf(r), r.teamName, r.hasTeam ? "yes" : "no", r.leadName, r.leadTg, formatPhone(r.phone), r.people];
      peopleOf(r).forEach((m, i) =>
        lines.push([...base, m.name, m.phone, m.tg ? `@${m.tg}` : "", i === 0 ? r.experience : "", i === 0 ? r.motivation : ""].map(cell).join(",")),
      );
    }
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "lumora-13-december-form.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const last = q.data?.sync;
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-[clamp(22px,3vw,30px)]">
            <ClipboardList size={24} aria-hidden className="text-sky" /> {t("admin.forms.title")}
          </h1>
          <p className="mt-1 max-w-[70ch] text-[14px] text-mist">{t("admin.forms.lead")}</p>
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <button type="button" className={btn.secondary} onClick={refresh} disabled={sync === "busy"}>
            {sync === "busy" ? <Spinner /> : <RefreshCw size={16} aria-hidden />}
            {sync === "busy" ? t("admin.forms.syncing") : t("admin.forms.sync")}
          </button>
          <span className={`text-[12px] ${sync === "failed" || last?.error ? "text-bad-ink" : "text-mist"}`} role="status">
            {sync === "failed"
              ? t("admin.forms.syncFailed")
              : last?.finishedAt
                ? t("admin.forms.lastSync", { when: time(last.finishedAt), n: last.rows ?? 0 })
                : t("admin.forms.never")}
          </span>
        </div>
      </div>

      {q.error && <ErrorNote>{q.error}</ErrorNote>}
      {q.loading && !q.data ? (
        <Skeleton rows={3} className="h-20" />
      ) : (
        <>
          <DeskList rows={rows} />

          <Totals rows={rows} onExport={(id, kind) => exportRegion(kind, id, CITIES, rows.filter((r) => !r.test && r.repeatOf === null && (id === "all" || r.hackathonId === id)).map((r) => ({ city: cityOf(r), team: noTeam(r) ? "" : r.teamName.trim(), submittedAt: r.submittedAt, people: peopleOf(r).map((p) => ({ ...p, platform: onPlatform(platform, p.tg) })) })))} />

          {/* every filter in one frame: city and search on top, then team, people and order, the count below */}
          <section aria-label={t("admin.forms.filters")} className="rounded-xl border border-line bg-surface">
            <div className="flex flex-wrap items-end justify-between gap-4 p-4">
              <Segment
                label={t("admin.forms.city")}
                value={city}
                onChange={setCity}
                options={[{ value: "all", label: t("admin.forms.allCities") }, ...CITIES.map((c) => ({ value: c.id, label: cityLabel(c.city) }))]}
              />
              <label className="grid w-full gap-1.5 sm:w-72">
                <span className="text-[12px] font-medium text-mist">{t("admin.forms.find")}</span>
                <span className="relative">
                  <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist" />
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={t("admin.forms.search")}
                    className="min-h-11 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-[14px] outline-none focus:border-sky"
                  />
                </span>
              </label>
            </div>
            <Filters team={team} setTeam={setTeam} size={size} setSize={setSize} range={range} setRange={setRange} order={order} setOrder={setOrder} plat={plat} setPlat={setPlat} />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px]">
              <span className="font-semibold">{tp("admin.forms.shown", shown.length, { n: shown.length })}</span>
              <div className="flex flex-wrap gap-2">
                {filtered && (
                  <button type="button" className={`${btn.sm} text-sky hover:bg-tint`} onClick={reset}>
                    {t("admin.forms.reset")}
                  </button>
                )}
                <button type="button" className={`${btn.sm} border border-line text-ink hover:bg-tint`} onClick={exportCsv} disabled={!shown.length}>
                  <Download size={14} aria-hidden /> {t("admin.forms.csv")}
                </button>
              </div>
            </div>
          </section>

          {shown.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line p-8 text-center text-[14px] text-mist">{t("admin.forms.none")}</p>
          ) : (
            <ul className="grid gap-2">
              {shown.map((r) => (
                <Entry key={r.id} r={r} platform={platform} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

type Opt<T extends string> = { value: T; label: string };
export type Size = "all" | "one" | "full" | "range";
export type Range = { from: number; to: number };
/** the most people an answer lists (the form allows a lead and up to 5 members) */
const MAX_PEOPLE = 7;

/* "from [- 2 +] to [- 4 +]": the people range, each end moved by one; from never passes to */
function RangePicker({ value, onChange }: { value: Range; onChange: (f: (v: Range) => Range) => void }) {
  // from the latest value, so quick taps all count
  const step = (k: keyof Range, d: number) =>
    onChange((cur) => {
      const next = { ...cur, [k]: Math.min(MAX_PEOPLE, Math.max(1, cur[k] + d)) };
      if (next.from > next.to) {
        if (k === "from") next.to = next.from;
        else next.from = next.to;
      }
      return next;
    });
  const end = (k: keyof Range, label: string) => (
    <div className="flex items-center gap-1">
      <span className="px-1 text-[13px] text-mist">{label}</span>
      <button type="button" onClick={() => step(k, -1)} disabled={value[k] <= 1} aria-label={`${label} −1`} className="grid h-10 w-9 place-items-center rounded-md text-[18px] font-semibold text-ink hover:bg-tint disabled:opacity-30">
        −
      </button>
      <output aria-live="polite" className="w-6 text-center text-[15px] font-bold tabular-nums">{value[k]}</output>
      <button type="button" onClick={() => step(k, 1)} disabled={value[k] >= MAX_PEOPLE} aria-label={`${label} +1`} className="grid h-10 w-9 place-items-center rounded-md text-[18px] font-semibold text-ink hover:bg-tint disabled:opacity-30">
        +
      </button>
    </div>
  );
  return (
    <div role="group" aria-label={t("admin.forms.size.range")} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-blue bg-surface px-1 sm:w-fit">
      {end("from", t("admin.forms.size.from"))}
      <span className="h-6 w-px bg-line" aria-hidden />
      {end("to", t("admin.forms.size.to"))}
    </div>
  );
}

/* one labelled row of buttons joined into one control, split by thin lines; the chosen one is blue */
function Segment<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Opt<T>[]; onChange: (v: T) => void }) {
  return (
    <div className="grid min-w-0 max-w-full gap-1.5">
      <span className="text-[12px] font-medium text-mist">{label}</span>
      <div role="group" aria-label={label} className="flex max-w-full divide-x divide-line overflow-x-auto rounded-lg border border-line bg-surface">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={`min-h-11 min-w-12 shrink-0 whitespace-nowrap px-4 text-center text-[14px] font-semibold transition-colors ${value === o.value ? "bg-blue text-white" : "text-ink hover:bg-tint"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* who came with a team, how many people, and the order of the answers */
export function Filters({
  team,
  setTeam,
  size,
  setSize,
  range,
  setRange,
  order,
  setOrder,
  plat,
  setPlat,
}: {
  team: "all" | "team" | "solo";
  setTeam: (v: "all" | "team" | "solo") => void;
  size: Size;
  setSize: (v: Size) => void;
  range: Range;
  setRange: (f: (v: Range) => Range) => void;
  order: "new" | "old";
  setOrder: (v: "new" | "old") => void;
  /** the platform filter shows only where these are given (the form answers page) */
  plat?: "all" | "on" | "off";
  setPlat?: (v: "all" | "on" | "off") => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-4 border-t border-line bg-paper/40 p-4">
      <Segment
        label={t("admin.forms.teamFilter")}
        value={team}
        onChange={setTeam}
        options={[
          { value: "all", label: t("admin.forms.team.all") },
          { value: "team", label: t("admin.forms.team.team") },
          { value: "solo", label: t("admin.forms.team.solo") },
        ]}
      />
      <div className="flex flex-wrap items-end gap-2">
        <Segment
          label={t("admin.forms.people")}
          value={size}
          onChange={setSize}
          options={[
            { value: "all", label: t("admin.forms.size.all") },
            { value: "one", label: "1" },
            { value: "full", label: "4–5" },
            { value: "range", label: t("admin.forms.size.range") },
          ]}
        />
        {size === "range" && <RangePicker value={range} onChange={setRange} />}
      </div>
      {plat && setPlat && (
        <Segment
          label={t("admin.forms.platform")}
          value={plat}
          onChange={setPlat}
          options={[
            { value: "all", label: t("admin.forms.team.all") },
            { value: "on", label: t("admin.forms.plat.on") },
            { value: "off", label: t("admin.forms.plat.off") },
          ]}
        />
      )}
      <Segment
        label={t("admin.forms.order")}
        value={order}
        onChange={setOrder}
        options={[
          { value: "new", label: t("admin.forms.orderNew") },
          { value: "old", label: t("admin.forms.orderOld") },
        ]}
      />
    </div>
  );
}

/* one table for all cities: answers, with and without a team, people in the lists */
function Totals({ rows, onExport }: { rows: Row[]; onExport: (id: string, kind: "docx" | "csv") => void }) {
  // answers sent again and test answers are left out; each person is counted once
  const line = (all: Row[]) => {
    const list = all.filter((r) => r.repeatOf === null && !r.test);
    return {
      answers: list.length,
      teams: list.filter((r) => r.people > 1).length,
      solo: list.filter((r) => r.people <= 1).length,
      people: all.reduce((s, r) => s + r.fresh, 0),
      on: all.reduce((s, r) => s + r.freshOn, 0),
    };
  };
  const repeats = rows.filter((r) => r.repeatOf !== null).length;
  const tests = rows.filter((r) => r.test).length;
  const unchecked = rows.filter((r) => !r.checked).length;
  const all = line(rows);
  const cols: { k: keyof ReturnType<typeof line>; label: string }[] = [
    { k: "answers", label: t("admin.forms.col.answers") },
    { k: "teams", label: t("admin.forms.col.teams") },
    { k: "solo", label: t("admin.forms.col.solo") },
    { k: "people", label: t("admin.forms.col.people") },
    { k: "on", label: t("admin.forms.col.on") },
  ];
  const exportCell = (id: string) => (
    <td className="px-4 py-2 text-right">
      <span className="inline-flex divide-x divide-line overflow-hidden rounded-lg border border-line">
        <button type="button" onClick={() => onExport(id, "docx")} className="min-h-9 px-3 text-[13px] font-semibold hover:bg-tint">
          Word
        </button>
        <button type="button" onClick={() => onExport(id, "csv")} className="min-h-9 px-3 text-[13px] font-semibold hover:bg-tint">
          CSV
        </button>
      </span>
    </td>
  );
  return (
    <Card className="overflow-x-auto p-0 md:p-0">
      <table className="w-full min-w-[640px] text-left text-[14px]">
        <thead>
          <tr className="border-b border-line text-[12px] text-mist">
            <th className="px-5 py-3 font-medium">{t("admin.forms.col.city")}</th>
            {cols.map((c) => (
              <th key={c.k} className="px-4 py-3 text-right font-medium">{c.label}</th>
            ))}
            <th className="px-4 py-3 text-right font-medium">{t("admin.forms.col.export")}</th>
          </tr>
        </thead>
        <tbody>
          {CITIES.map((c) => {
            const v = line(rows.filter((r) => r.hackathonId === c.id));
            return (
              <tr key={c.id} className="border-b border-line/60">
                <td className="px-5 py-3 font-semibold">{cityLabel(c.city)}</td>
                {cols.map((col) => (
                  <td key={col.k} className={`px-4 py-3 text-right tabular-nums ${col.k === "on" ? "text-good" : ""}`}>{n(v[col.k])}</td>
                ))}
                {exportCell(c.id)}
              </tr>
            );
          })}
          <tr>
            <td className="px-5 py-3 font-semibold">{t("admin.forms.total")}</td>
            {cols.map((col) => (
              <td key={col.k} className={`px-4 py-3 text-right font-bold tabular-nums ${col.k === "answers" ? "text-accent" : col.k === "on" ? "text-good" : ""}`}>{n(all[col.k])}</td>
            ))}
            {exportCell("all")}
          </tr>
        </tbody>
      </table>
      <p className="border-t border-line px-5 py-2.5 text-[12px] text-mist">
        {tp("admin.forms.repeatsNote", repeats, { n: repeats })}{" "}
        {tests > 0 && `${tp("admin.forms.testsNote", tests, { n: tests })} `}
        {t("admin.forms.onNote")}{" "}
        {unchecked === 0 ? t("admin.forms.allChecked") : tp("admin.forms.uncheckedNote", unchecked, { n: unchecked })}
      </p>
    </Card>
  );
}

type Person = { name: string; phone: string; tg: string; lead: boolean };

/** the people of one answer, the lead first: the lead's own phone and username fill what the list left out */
function peopleOf(r: Row): Person[] {
  const at = leadIndex(r, r.members);
  const leadTg = normTg(r.leadTg);
  const m = at >= 0 ? r.members[at] : null;
  const lead: Person = {
    name: m?.name || r.leadName,
    phone: formatPhone(m?.phone || r.phone),
    tg: normTg(m?.tg || "") || leadTg,
    lead: true,
  };
  const rest = r.members.filter((_, i) => i !== at).map((x) => ({ name: x.name, phone: x.phone ? formatPhone(x.phone) : "", tg: normTg(x.tg), lead: false }));
  return [lead, ...rest];
}

function Entry({ r, platform, open, onToggle }: { r: Row; platform: Platform; open: boolean; onToggle: () => void }) {
  const toast = useToast();
  const solo = noTeam(r);
  const people = peopleOf(r);
  async function copy(s: string) {
    try {
      await navigator.clipboard.writeText(s);
      toast(t("admin.teams.copied", { text: s.length > 40 ? `${s.slice(0, 40)}…` : s }));
    } catch {
      /* clipboard blocked */
    }
  }
  // "Team: W (Tashkent)" then one line per person: name, phone, username
  const teamText = () =>
    [
      `${t("admin.forms.teamLine", { name: noTeam(r) ? t("admin.forms.noTeam") : r.teamName })} (${cityLabel(cityOf(r))})`,
      ...people.map((p, i) =>
        [`${i + 1}. ${p.name || "—"}${p.lead ? ` (${t("admin.forms.leadMark")})` : ""}`, p.phone, p.tg ? `@${p.tg}` : ""].filter(Boolean).join(" — "),
      ),
    ].join("\n");

  return (
    <li className="rounded-xl border border-line bg-surface">
      <button type="button" onClick={onToggle} aria-expanded={open} className="grid w-full gap-x-4 gap-y-1 px-4 py-3.5 text-left md:grid-cols-[1.3fr_1.4fr_110px_80px_24px] md:items-center md:px-5">
        <span className="min-w-0">
          <span className="block truncate text-[16px] font-semibold">{solo ? t("admin.forms.noTeam") : r.teamName}</span>
          <span className="mt-0.5 flex flex-wrap gap-1.5">
            {r.test && <Pill tone="line">{t("admin.forms.test")}</Pill>}
            {r.repeatOf !== null && <Pill tone="line">{t("admin.forms.repeatOf", { team: r.repeatOf })}</Pill>}
            {r.on > 0 && <Pill tone="good">{t("admin.forms.onN", { n: r.on, of: r.people })}</Pill>}
            {r.hasTeam === false && !solo && <Pill tone="line">{t("admin.forms.notFull")}</Pill>}
          </span>
        </span>
        <span className="min-w-0 text-[14px]">
          <span className="block truncate">{r.leadName}</span>
          <span className="block truncate text-[13px] text-mist">{r.leadTg ? `@${normTg(r.leadTg)}` : ""}</span>
        </span>
        <span className="text-[13px] text-mist">{cityLabel(cityOf(r))}</span>
        <span className="text-[13px] tabular-nums">{tp("admin.forms.peopleN", r.people, { n: r.people })}</span>
        <ChevronDown size={18} aria-hidden className={`hidden text-mist transition-transform md:block ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="grid gap-5 border-t border-line px-4 py-4 md:px-5">
          <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-[14px]">
            <span className="text-mist">{t("admin.forms.sent", { when: time(r.submittedAt) })}</span>
            {r.phone && <PhoneText phone={formatPhone(r.phone)} />}
            {r.leadTg && (
              <a className="inline-flex items-center gap-1 font-medium text-sky underline-offset-4 hover:underline" href={`https://t.me/${normTg(r.leadTg)}`} target="_blank" rel="noreferrer">
                @{normTg(r.leadTg)} <ExternalLink size={13} aria-hidden />
              </a>
            )}
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold">{t("admin.forms.members")}</h3>
              <button type="button" className={`${btn.sm} border border-line text-ink hover:bg-tint`} onClick={() => copy(teamText())}>
                <Copy size={13} aria-hidden /> {t("admin.forms.copyTeam")}
              </button>
            </div>
            <ul className="divide-y divide-line/60 rounded-lg border border-line text-[14px]">
              {people.map((p, i) => (
                <li key={i} className="grid items-center gap-x-4 gap-y-1 px-3 py-2 sm:grid-cols-[1.3fr_1fr_1fr]">
                  <span className="font-medium">
                    {p.name || "—"}
                    {p.lead && <span className="ml-2 text-[12px] font-semibold text-sky">{t("admin.forms.leadMark")}</span>}
                    <PlatformMark u={onPlatform(platform, p.tg)} />
                  </span>
                  <span className="flex min-h-9 items-center gap-1">
                    {p.phone ? (
                      <>
                        <PhoneText phone={p.phone} />
                        <CopyIcon label={t("admin.forms.copyPhone")} onClick={() => copy(p.phone)} />
                      </>
                    ) : (
                      <span className="text-mist">—</span>
                    )}
                  </span>
                  <span className="flex min-h-9 items-center gap-1">
                    {p.tg ? (
                      <>
                        <a className="text-sky underline-offset-4 hover:underline" href={`https://t.me/${p.tg}`} target="_blank" rel="noreferrer">
                          @{p.tg}
                        </a>
                        <CopyIcon label={t("admin.forms.copyTg")} onClick={() => copy(`@${p.tg}`)} />
                      </>
                    ) : (
                      <span className="text-mist">—</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {r.checkedMembers && <p className="mt-2 text-[13px] text-sky">{t("admin.forms.fixedByHand")}</p>}
            {r.membersRaw && (
              <details className="mt-2 text-[13px]">
                <summary className="cursor-pointer text-mist">{t("admin.forms.raw")}</summary>
                <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-tint p-3 font-body text-[13px]">{r.membersRaw}</pre>
              </details>
            )}
          </div>

          {r.experience && (
            <div>
              <h3 className="text-[15px] font-semibold">{t("admin.forms.experience")}</h3>
              <p className="mt-1 whitespace-pre-wrap text-[14px] text-mist">{r.experience}</p>
            </div>
          )}
          {r.motivation && (
            <div>
              <h3 className="text-[15px] font-semibold">{t("admin.forms.motivation")}</h3>
              <p className="mt-1 whitespace-pre-wrap text-[14px] text-mist">{r.motivation}</p>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function CopyIcon({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-mist transition-colors hover:bg-tint hover:text-ink">
      <Copy size={14} aria-hidden />
    </button>
  );
}

/* shown as "+998 (90) 807 09 17" so the operator code stands out; copying still gives "+998 90 807 09 17" */
export function PhoneText({ phone }: { phone: string }) {
  const m = phone.match(/^\+998 (\d{2}) (.+)$/);
  return <span className="whitespace-nowrap text-[15px] font-semibold tabular-nums">{m ? `+998 (${m[1]}) ${m[2]}` : phone}</span>;
}

/* under a person: registered in a team on the platform, or only has an account */
function PlatformMark({ u }: { u: PlatformUser | null }) {
  if (!u) return null;
  return (
    <span className="mt-0.5 block text-[12px] font-medium text-good">
      {u.team ? t("admin.forms.inTeam", { team: u.team, city: cityLabel(CITIES.find((c) => c.id === u.hid)?.city ?? "") }) : t("admin.forms.hasAccount")}
    </span>
  );
}

/* the list of selected teams goes to the check-in desk (owner, 13 Dec 2026): paste the team names in
   the published order, check that each one is found among the counted answers of that city, then send
   them; the desk then shows only these teams. Sending again replaces the list. */
function DeskList({ rows }: { rows: Row[] }) {
  const toast = useToast();
  const [city, setCity] = useState(CITIES[0].id);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const names = text.split(/\r?\n/).map((l) => l.replace(/^\s*\d+[.)]?\s+/, "").trim()).filter(Boolean);
  const key = (s: string) => s.trim().toLowerCase();
  const counted = rows.filter((r) => r.hackathonId === city && !r.test && r.repeatOf === null && !noTeam(r));
  const found = names.map((n) => ({ n, r: counted.find((r) => key(r.teamName) === key(n)) ?? null }));
  const missing = found.filter((x) => !x.r);
  const people = found.reduce((s, x) => s + (x.r ? peopleOf(x.r).length : 0), 0);

  async function send() {
    if (!window.confirm(t("admin.forms.desk.confirm", { n: found.length, city: cityLabel(CITIES.find((c) => c.id === city)?.city ?? "") }))) return;
    setBusy(true);
    setError(null);
    try {
      const list = found.map((x) => ({ name: x.r ? x.r.teamName.trim() : x.n, people: x.r ? peopleOf(x.r).map((p) => ({ name: p.name, tg: p.tg, phone: p.phone, lead: p.lead })) : [] }));
      const r = await staff.deskImport(city, list);
      const msg = t("admin.forms.desk.done", { n: r.teams, made: r.made, used: r.used });
      setDone(msg);
      toast(msg);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="text-[17px]">{t("admin.forms.desk.title")}</h2>
      <p className="mt-1 max-w-[70ch] text-[13px] text-mist">{t("admin.forms.desk.lead")}</p>
      <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="grid gap-3">
          <Segment label={t("admin.forms.city")} value={city} onChange={(v) => { setCity(v); setDone(null); }} options={CITIES.map((c) => ({ value: c.id, label: cityLabel(c.city) }))} />
          <label className="grid gap-1.5">
            <span className="text-[12px] font-medium text-mist">{t("admin.forms.desk.names")}</span>
            <textarea
              value={text}
              onChange={(e) => { setText(e.target.value); setDone(null); }}
              rows={8}
              placeholder={"TechStars\n1coin\nSmartFem AI"}
              className="w-full rounded-lg border border-line bg-surface p-3 text-[14px] outline-none focus:border-sky"
            />
          </label>
        </div>
        <div className="grid content-start gap-2 text-[14px]">
          {names.length === 0 ? (
            <p className="text-mist">{t("admin.forms.desk.empty")}</p>
          ) : (
            <>
              <p className="font-semibold">{t("admin.forms.desk.found", { n: found.length - missing.length, all: found.length, people })}</p>
              {missing.length > 0 && (
                <p className="text-bad-ink">{t("admin.forms.desk.missing", { list: missing.map((x) => x.n).join(", ") })}</p>
              )}
              <ol className="max-h-64 overflow-auto rounded-lg border border-line text-[13px]">
                {found.map((x, i) => (
                  <li key={i} className="flex justify-between gap-3 border-b border-line/60 px-3 py-1.5 last:border-0">
                    <span>{String(i + 1).padStart(2, "0")} {x.r ? x.r.teamName.trim() : x.n}</span>
                    <span className={x.r ? "text-mist" : "text-bad-ink"}>{x.r ? tp("admin.forms.peopleN", peopleOf(x.r).length, { n: peopleOf(x.r).length }) : t("admin.forms.desk.notFound")}</span>
                  </li>
                ))}
              </ol>
              <button type="button" className={`${btn.primary} mt-1 w-fit`} onClick={send} disabled={busy || missing.length > 0}>
                {busy && <Spinner />} {t("admin.forms.desk.send", { n: found.length })}
              </button>
              {done && <p className="text-good">{done}</p>}
              {error && <ErrorNote>{error}</ErrorNote>}
            </>
          )}
        </div>
      </div>
    </Card>
  );
}
