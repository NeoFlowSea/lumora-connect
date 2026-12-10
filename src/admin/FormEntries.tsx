import { useMemo, useState } from "react";
import { ChevronDown, ClipboardList, Copy, Download, ExternalLink, RefreshCw, Search } from "lucide-react";
import { forms, leadIndex, normTg, parseMembers, type FormEntry, type Member } from "../api/forms";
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

type Row = FormEntry & { members: Member[]; people: number; repeat: boolean };

export function FormEntries() {
  useLang();
  const toast = useToast();
  const q = useApi(() => forms.list(), []);
  const [city, setCity] = useState<string>("all");
  const [team, setTeam] = useState<"all" | "team" | "solo">("all");
  const [size, setSize] = useState<{ from: number; to: number }>({ from: 0, to: 0 }); // 0 = no limit
  const [order, setOrder] = useState<"new" | "old">("new");
  const [text, setText] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [sync, setSync] = useState<"idle" | "busy" | "done" | "failed">("idle");

  const rows: Row[] = useMemo(() => {
    const list = q.data?.entries ?? [];
    const seen = new Map<string, number>();
    return list.map((e) => {
      const members = parseMembers(e.membersRaw);
      const key = `${e.hackathonId}|${normTg(e.leadTg) || e.leadName.toLowerCase()}`;
      const before = seen.get(key) ?? 0;
      seen.set(key, before + 1);
      return { ...e, members, people: members.length + (leadIndex(e, members) >= 0 ? 0 : 1), repeat: before > 0 };
    });
  }, [q.data]);

  const shown = rows
    .filter((r) => city === "all" || r.hackathonId === city)
    .filter((r) => team === "all" || (team === "team" ? !noTeam(r) : noTeam(r)))
    .filter((r) => (!size.from || r.people >= size.from) && (!size.to || r.people <= size.to))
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
      const base = [r.submittedAt ?? "", cityOf(r), r.teamName, r.hasTeam ? "yes" : "no", r.leadName, r.leadTg, r.phone, r.people];
      const ms = r.members.length ? r.members : [{ name: "", phone: "", tg: "" }];
      ms.forEach((m, i) => lines.push([...base, m.name, m.phone, m.tg, i === 0 ? r.experience : "", i === 0 ? r.motivation : ""].map(cell).join(",")));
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
          <Totals rows={rows} />

          <div className="flex flex-wrap items-center gap-2">
            {[{ id: "all", label: t("admin.forms.allCities") }, ...CITIES.map((c) => ({ id: c.id, label: cityLabel(c.city) }))].map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCity(c.id)}
                aria-pressed={city === c.id}
                className={`min-h-10 rounded-lg px-3.5 text-[14px] font-semibold transition-colors ${city === c.id ? "bg-blue text-white" : "border border-line text-ink hover:bg-tint"}`}
              >
                {c.label}
              </button>
            ))}
            <div className="relative ml-auto w-full sm:w-72">
              <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist" />
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("admin.forms.search")}
                aria-label={t("admin.forms.search")}
                className="min-h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-[14px] outline-none focus:border-sky"
              />
            </div>
          </div>

          <Filters team={team} setTeam={setTeam} size={size} setSize={setSize} order={order} setOrder={setOrder} />

          <div className="flex items-center justify-between gap-3 text-[13px] text-mist">
            <span>{tp("admin.forms.shown", shown.length, { n: shown.length })}</span>
            <button type="button" className={`${btn.sm} border border-line text-ink hover:bg-tint`} onClick={exportCsv} disabled={!shown.length}>
              <Download size={14} aria-hidden /> {t("admin.forms.csv")}
            </button>
          </div>

          {shown.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line p-8 text-center text-[14px] text-mist">{t("admin.forms.none")}</p>
          ) : (
            <ul className="grid gap-2">
              {shown.map((r) => (
                <Entry key={r.id} r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

const SIZES = [0, 1, 2, 3, 4, 5, 6, 7];
const PRESETS: { from: number; to: number }[] = [
  { from: 4, to: 5 },
  { from: 2, to: 3 },
  { from: 1, to: 1 },
  { from: 6, to: 0 },
];

/* who has a team, how many people (from-to, with quick picks) and the order of the answers */
function Filters({
  team,
  setTeam,
  size,
  setSize,
  order,
  setOrder,
}: {
  team: "all" | "team" | "solo";
  setTeam: (v: "all" | "team" | "solo") => void;
  size: { from: number; to: number };
  setSize: (v: { from: number; to: number }) => void;
  order: "new" | "old";
  setOrder: (v: "new" | "old") => void;
}) {
  const seg = (on: boolean) => `min-h-10 px-3.5 text-[14px] font-semibold transition-colors ${on ? "bg-blue text-white" : "text-ink hover:bg-tint"}`;
  const sel = "min-h-10 rounded-lg border border-line bg-surface px-2.5 text-[14px] outline-none focus:border-sky";
  const label = (p: { from: number; to: number }) =>
    p.to === 0 ? t("admin.forms.sizeFrom", { n: p.from }) : p.from === p.to ? String(p.from) : `${p.from}–${p.to}`;
  return (
    <div className="grid gap-3 rounded-xl border border-line p-3 md:grid-cols-[auto_1fr_auto] md:items-center md:gap-5 md:p-4">
      <div role="group" aria-label={t("admin.forms.teamFilter")} className="inline-flex w-fit overflow-hidden rounded-lg border border-line">
        {(["all", "team", "solo"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={team === k} onClick={() => setTeam(k)} className={seg(team === k)}>
            {t(`admin.forms.team.${k}`)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[14px]">
        <span className="text-mist">{t("admin.forms.people")}</span>
        <select aria-label={t("admin.forms.sizeMin")} className={sel} value={size.from} onChange={(e) => setSize({ ...size, from: Number(e.target.value) })}>
          {SIZES.map((v) => (
            <option key={v} value={v}>{v ? t("admin.forms.from", { n: v }) : t("admin.forms.fromAny")}</option>
          ))}
        </select>
        <select aria-label={t("admin.forms.sizeMax")} className={sel} value={size.to} onChange={(e) => setSize({ ...size, to: Number(e.target.value) })}>
          {SIZES.map((v) => (
            <option key={v} value={v}>{v ? t("admin.forms.to", { n: v }) : t("admin.forms.toAny")}</option>
          ))}
        </select>
        {PRESETS.map((p) => {
          const on = size.from === p.from && size.to === p.to;
          return (
            <button
              key={`${p.from}-${p.to}`}
              type="button"
              aria-pressed={on}
              onClick={() => setSize(on ? { from: 0, to: 0 } : p)}
              className={`min-h-10 rounded-lg px-3 text-[13px] font-semibold transition-colors ${on ? "bg-blue text-white" : "border border-line text-ink hover:bg-tint"}`}
            >
              {label(p)}
            </button>
          );
        })}
      </div>

      <select aria-label={t("admin.forms.order")} className={sel} value={order} onChange={(e) => setOrder(e.target.value as "new" | "old")}>
        <option value="new">{t("admin.forms.orderNew")}</option>
        <option value="old">{t("admin.forms.orderOld")}</option>
      </select>
    </div>
  );
}

/* one table for all cities: answers, with and without a team, people in the lists */
function Totals({ rows }: { rows: Row[] }) {
  const line = (list: Row[]) => ({
    answers: list.length,
    teams: list.filter((r) => !noTeam(r)).length,
    solo: list.filter((r) => noTeam(r)).length,
    people: list.reduce((s, r) => s + r.people, 0),
  });
  const all = line(rows);
  const cols: { k: keyof ReturnType<typeof line>; label: string }[] = [
    { k: "answers", label: t("admin.forms.col.answers") },
    { k: "teams", label: t("admin.forms.col.teams") },
    { k: "solo", label: t("admin.forms.col.solo") },
    { k: "people", label: t("admin.forms.col.people") },
  ];
  return (
    <Card className="overflow-x-auto p-0 md:p-0">
      <table className="w-full min-w-[480px] text-left text-[14px]">
        <thead>
          <tr className="border-b border-line text-[12px] text-mist">
            <th className="px-5 py-3 font-medium">{t("admin.forms.col.city")}</th>
            {cols.map((c) => (
              <th key={c.k} className="px-4 py-3 text-right font-medium">{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CITIES.map((c) => {
            const v = line(rows.filter((r) => r.hackathonId === c.id));
            return (
              <tr key={c.id} className="border-b border-line/60">
                <td className="px-5 py-3 font-semibold">{cityLabel(c.city)}</td>
                {cols.map((col) => (
                  <td key={col.k} className="px-4 py-3 text-right tabular-nums">{n(v[col.k])}</td>
                ))}
              </tr>
            );
          })}
          <tr>
            <td className="px-5 py-3 font-semibold">{t("admin.forms.total")}</td>
            {cols.map((col) => (
              <td key={col.k} className={`px-4 py-3 text-right font-bold tabular-nums ${col.k === "answers" ? "text-accent" : ""}`}>{n(all[col.k])}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="border-t border-line px-5 py-2.5 text-[12px] text-mist">{t("admin.forms.peopleNote")}</p>
    </Card>
  );
}

function Entry({ r, open, onToggle }: { r: Row; open: boolean; onToggle: () => void }) {
  const toast = useToast();
  const solo = noTeam(r);
  const leadAt = leadIndex(r, r.members);
  const leadIn = leadAt >= 0;
  async function copy(s: string) {
    try {
      await navigator.clipboard.writeText(s);
      toast(t("admin.teams.copied", { text: s.length > 40 ? `${s.slice(0, 40)}…` : s }));
    } catch {
      /* clipboard blocked */
    }
  }
  const tgs = [r.leadTg, ...r.members.map((m) => m.tg)].map(normTg).filter(Boolean);
  const unique = [...new Set(tgs)].map((x) => `@${x}`);

  return (
    <li className="rounded-xl border border-line bg-surface">
      <button type="button" onClick={onToggle} aria-expanded={open} className="grid w-full gap-x-4 gap-y-1 px-4 py-3.5 text-left md:grid-cols-[1.3fr_1.4fr_110px_80px_24px] md:items-center md:px-5">
        <span className="min-w-0">
          <span className="block truncate text-[16px] font-semibold">{solo ? t("admin.forms.noTeam") : r.teamName}</span>
          <span className="mt-0.5 flex flex-wrap gap-1.5">
            {r.repeat && <Pill tone="line">{t("admin.forms.repeat")}</Pill>}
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
            {r.phone && (
              <button type="button" className="font-medium underline-offset-4 hover:underline" onClick={() => copy(r.phone)}>
                {r.phone}
              </button>
            )}
            {r.leadTg && (
              <a className="inline-flex items-center gap-1 font-medium text-sky underline-offset-4 hover:underline" href={`https://t.me/${normTg(r.leadTg)}`} target="_blank" rel="noreferrer">
                @{normTg(r.leadTg)} <ExternalLink size={13} aria-hidden />
              </a>
            )}
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold">{t("admin.forms.members")}</h3>
              {unique.length > 0 && (
                <button type="button" className={`${btn.sm} border border-line text-ink hover:bg-tint`} onClick={() => copy(unique.join(" "))}>
                  <Copy size={13} aria-hidden /> {t("admin.forms.copyAll")}
                </button>
              )}
            </div>
            <ul className="divide-y divide-line/60 rounded-lg border border-line text-[14px]">
              {!leadIn && (
                <li className="grid gap-x-4 gap-y-0.5 px-3 py-2.5 sm:grid-cols-[1.4fr_1fr_1fr]">
                  <span className="font-medium">
                    {r.leadName} <span className="ml-1 text-[12px] font-semibold text-sky">{t("admin.forms.leadMark")}</span>
                  </span>
                  <span className="tabular-nums text-mist">{r.phone}</span>
                  <span className="text-mist">{r.leadTg ? `@${normTg(r.leadTg)}` : ""}</span>
                </li>
              )}
              {r.members.map((m, i) => {
                const isLead = i === leadAt;
                return (
                  <li key={i} className="grid gap-x-4 gap-y-0.5 px-3 py-2.5 sm:grid-cols-[1.4fr_1fr_1fr]">
                    <span className="font-medium">
                      {m.name || "—"}
                      {isLead && <span className="ml-2 text-[12px] font-semibold text-sky">{t("admin.forms.leadMark")}</span>}
                    </span>
                    <span className="tabular-nums text-mist">{m.phone}</span>
                    <span>
                      {m.tg ? (
                        <a className="text-sky underline-offset-4 hover:underline" href={`https://t.me/${m.tg}`} target="_blank" rel="noreferrer">
                          @{m.tg}
                        </a>
                      ) : (
                        <span className="text-mist">—</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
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
