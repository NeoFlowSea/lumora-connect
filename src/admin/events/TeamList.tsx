import { useMemo, useState } from "react";
import { BadgeCheck, Check, ChevronDown, Copy, Download, ExternalLink, FileText, Search, Users } from "lucide-react";
import type { TeamWithLead } from "../../api";
import { formatPhone, normTg } from "../../api/forms";
import type { Hackathon } from "../../api/types";
import { Empty } from "../../components/form";
import { Pill, btn, useToast } from "../../components/ui";
import { fmtDate, t, tp, trackLabel } from "../../i18n";
import { lumora } from "../../content/lumora";
import { CopyIcon, Filters, PhoneText, type Range, type Size } from "../FormEntries";
import { TeamActions } from "./TeamActions";

/* the registered teams of one event, shown like the form answers page (owner, 12 Dec 2026): the same
   filters (team or alone, how many people, order), one row per team that opens to the lead's phone and
   Telegram and every member's Telegram with copy buttons, and a download as a table or a Word file */

const time = (iso: string | undefined | null) => (iso ? fmtDate(iso, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

async function copyText(s: string, toast: (m: string) => void) {
  try {
    await navigator.clipboard.writeText(s);
    toast(t("admin.teams.copied", { text: s.length > 40 ? `${s.slice(0, 40)}…` : s }));
  } catch {
    /* clipboard blocked */
  }
}

function statusOf(x: TeamWithLead, ev: Hackathon): string {
  if (x.confirmedAt) return t("admin.teams.stConfirmed");
  if (x.confirmRequestedAt) return t("admin.teams.stWaiting", { n: x.people.filter((m) => m.confirmedAt).length, min: ev.teamMin });
  return t("admin.teams.stRegistered");
}

const leadOf = (x: TeamWithLead) => x.people.find((m) => m.isLead);
const leadTg = (x: TeamWithLead) => leadOf(x)?.username || normTg(x.contact) || "";

export function TeamList({ ev, teams }: { ev: Hackathon; teams: TeamWithLead[] }) {
  const [text, setText] = useState("");
  const [team, setTeam] = useState<"all" | "team" | "solo">("all");
  const [size, setSize] = useState<Size>("all");
  const [range, setRange] = useState<Range>({ from: 2, to: 4 });
  const [order, setOrder] = useState<"new" | "old">("new");
  const [open, setOpen] = useState<string | null>(null);
  const filtered = team !== "all" || size !== "all" || order !== "new" || text.trim() !== "";

  const shown = useMemo(() => {
    const s = text.trim().toLowerCase();
    return teams
      .filter((x) => team === "all" || (team === "team" ? x.people.length > 1 : x.people.length <= 1))
      .filter((x) => {
        const n = x.people.length;
        return size === "all" ? true : size === "one" ? n <= 1 : size === "full" ? n >= 4 && n <= 5 : n >= range.from && n <= range.to;
      })
      .filter(
        (x) =>
          !s ||
          [x.teamName, x.lead?.name ?? "", x.track, x.phone, x.contact, ...x.people.map((m) => `${m.name} ${m.username ?? ""}`)].some((v) => (v ?? "").toLowerCase().includes(s)),
      )
      .slice()
      .sort((a, b) => {
        const d = (a.createdAt ?? "").localeCompare(b.createdAt ?? "");
        return order === "old" ? d : -d;
      });
  }, [teams, team, size, range, order, text]);

  const people = shown.reduce((sum, x) => sum + x.people.length, 0);
  const yes = (v: unknown) => (v ? t("admin.teams.yes") : t("admin.teams.no"));

  function download(name: string, body: string, type: string) {
    const blob = new Blob([body], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // one line per person, the team's details repeated, so the table can be sorted and filtered in Google Sheets
  function exportSheet() {
    const head = [
      "registered", "team", "status", "track", "merge", "lead", "leadTg", "phone", "contact", "people", "member", "memberTg", "confirmed", "why",
    ].map((k) => t(`admin.teams.col.${k}`));
    const cell = (v: string | number) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [head.map(cell).join(",")];
    for (const x of shown) {
      const tg = leadTg(x);
      const base = [time(x.createdAt), x.teamName, statusOf(x, ev), x.track ? trackLabel(x.track) : "", yes(x.mergeOk), x.lead?.name ?? leadOf(x)?.name ?? "", tg ? `@${tg}` : "", x.phone ? formatPhone(x.phone) : "", x.contact, x.people.length];
      x.people.forEach((m, i) =>
        lines.push([...base, m.name, m.username ? `@${m.username}` : "", yes(m.confirmedAt), i === 0 ? x.motivation : ""].map(cell).join(",")),
      );
    }
    download(`${ev.id}-teams.csv`, "﻿" + lines.join("\r\n"), "text/csv;charset=utf-8");
  }

  // a Word file: the event, the totals, then each team with its lead and a table of members
  function exportWord() {
    const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const td = (s: string, head = false) => `<${head ? "th" : "td"} style="border:1px solid #999;padding:4px 8px;text-align:left">${esc(s)}</${head ? "th" : "td"}>`;
    const blocks = shown.map((x, i) => {
      const tg = leadTg(x);
      const info = [
        `${t("admin.teams.col.status")}: ${statusOf(x, ev)}`,
        x.track ? `${t("admin.teams.col.track")}: ${trackLabel(x.track)}` : "",
        `${t("admin.teams.col.lead")}: ${x.lead?.name ?? leadOf(x)?.name ?? ""}${tg ? ` (@${tg})` : ""}`,
        x.phone ? `${t("admin.teams.col.phone")}: ${formatPhone(x.phone)}` : "",
        x.mergeOk ? t("admin.teams.col.merge") : "",
        `${t("admin.teams.col.registered")}: ${time(x.createdAt)}`,
        x.motivation ? `${t("admin.teams.col.why")}: ${x.motivation}` : "",
      ].filter(Boolean);
      const rows = x.people
        .map((m, k) => `<tr>${td(String(k + 1))}${td(m.name + (m.isLead ? ` (${t("admin.forms.leadMark")})` : ""))}${td(m.username ? `@${m.username}` : "—")}${td(yes(m.confirmedAt))}</tr>`)
        .join("");
      return `<h2 style="font-size:14pt;margin:18pt 0 4pt">${i + 1}. ${esc(x.teamName)}</h2>${info.map((l) => `<p style="margin:0">${esc(l)}</p>`).join("")}
<table style="border-collapse:collapse;margin-top:6pt"><tr>${td("№", true)}${td(t("admin.teams.col.member"), true)}${td("Telegram", true)}${td(t("admin.teams.col.confirmed"), true)}</tr>${rows}</table>`;
    });
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(ev.title)}</title></head>
<body style="font-family:Calibri,Arial,sans-serif;font-size:11pt"><h1 style="font-size:18pt">${esc(t("admin.teams.exportTitle", { event: ev.title }))}</h1>
<p>${esc(t("admin.teams.exportSummary", { teams: shown.length, people, when: time(new Date().toISOString()) }))}</p>${blocks.join("\n")}</body></html>`;
    download(`${ev.id}-teams.doc`, "﻿" + html, "application/msword");
  }

  if (teams.length === 0) {
    return <Empty icon={<Users size={20} />} title={t("admin.teams.noneTitle")} text={t(ev.status === "registration_open" ? "admin.teams.noneOpen" : "admin.teams.noneClosed")} />;
  }

  return (
    <div className="grid gap-4">
      <section aria-label={t("admin.forms.filters")} className="rounded-xl border border-line bg-surface">
        <div className="p-4">
          <label className="grid w-full gap-1.5">
            <span className="text-[12px] font-medium text-mist">{t("admin.forms.find")}</span>
            <span className="relative">
              <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist" />
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("admin.teams.search")}
                className="min-h-11 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-[14px] outline-none focus:border-sky"
              />
            </span>
          </label>
        </div>
        <Filters team={team} setTeam={setTeam} size={size} setSize={setSize} range={range} setRange={setRange} order={order} setOrder={setOrder} />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px]">
          <span className="font-semibold">
            {t("admin.teams.shown", { n: shown.length })} · {tp("admin.forms.peopleN", people, { n: people })}
          </span>
          <div className="flex flex-wrap gap-2">
            {filtered && (
              <button
                type="button"
                className={`${btn.sm} text-sky hover:bg-tint`}
                onClick={() => {
                  setTeam("all");
                  setSize("all");
                  setOrder("new");
                  setText("");
                }}
              >
                {t("admin.forms.reset")}
              </button>
            )}
            <button type="button" className={`${btn.sm} border border-line text-ink hover:bg-tint`} onClick={exportSheet} disabled={!shown.length}>
              <Download size={14} aria-hidden /> {t("admin.teams.export.sheet")}
            </button>
            <button type="button" className={`${btn.sm} border border-line text-ink hover:bg-tint`} onClick={exportWord} disabled={!shown.length}>
              <FileText size={14} aria-hidden /> {t("admin.teams.export.word")}
            </button>
          </div>
        </div>
      </section>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-8 text-center text-[14px] text-mist">{t("admin.teams.noMatch")}</p>
      ) : (
        <ul className="grid gap-2">
          {shown.map((x) => (
            <TeamRow key={x.id} x={x} ev={ev} open={open === x.id} onToggle={() => setOpen(open === x.id ? null : x.id)} />
          ))}
        </ul>
      )}
    </div>
  );
}

function TeamRow({ x, ev, open, onToggle }: { x: TeamWithLead; ev: Hackathon; open: boolean; onToggle: () => void }) {
  const toast = useToast();
  const copy = (s: string) => copyText(s, toast);
  const tg = leadTg(x);
  const phone = x.phone ? formatPhone(x.phone) : "";
  const leadName = x.lead?.name ?? leadOf(x)?.name ?? t("admin.teams.deleted");
  const n = x.people.length;
  // "Team: W" then one line per person: name, username; the lead's phone on the lead's line
  const teamText = () =>
    [
      t("admin.forms.teamLine", { name: x.teamName }),
      ...x.people.map((m, i) =>
        [`${i + 1}. ${m.name || "—"}${m.isLead ? ` (${t("admin.forms.leadMark")})` : ""}`, m.isLead ? phone : "", m.username ? `@${m.username}` : ""].filter(Boolean).join(" — "),
      ),
    ].join("\n");

  return (
    <li className="rounded-xl border border-line bg-surface">
      <button type="button" onClick={onToggle} aria-expanded={open} className="grid w-full gap-x-4 gap-y-1 px-4 py-3.5 text-left md:grid-cols-[1.3fr_1.4fr_100px_24px] md:items-center md:px-5">
        <span className="min-w-0">
          <span className="block truncate text-[16px] font-semibold">{x.teamName}</span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            {x.confirmedAt ? (
              <Pill tone="good">{t("admin.teams.stConfirmed")}</Pill>
            ) : x.confirmRequestedAt ? (
              <Pill tone="line">{t("admin.teams.stWaiting", { n: x.people.filter((m) => m.confirmedAt).length, min: ev.teamMin })}</Pill>
            ) : null}
            {n < ev.teamMin && <Pill tone="line">{t("admin.teams.stSmall", { n, min: ev.teamMin })}</Pill>}
            {x.mergeOk && <Pill tone="blue">{t("admin.teams.stMerge")}</Pill>}
            {(x as { fromForm?: boolean }).fromForm && <Pill tone="line">{t("admin.teams.fromForm")}</Pill>}
            {(x as { selected?: boolean }).selected && <Pill tone="good">{t("admin.teams.selected")}</Pill>}
            {x.track && <Pill tone="tint">{trackLabel(x.track)}</Pill>}
          </span>
        </span>
        <span className="min-w-0 text-[14px]">
          <span className="flex items-center gap-1 truncate">
            {leadName}
            {x.lead?.verified && <BadgeCheck size={13} className="shrink-0 text-sky" aria-label={t("common.status.verified")} />}
          </span>
          <span className="block truncate text-[13px] text-mist">{tg ? `@${tg}` : ""}</span>
        </span>
        <span className="text-[13px] tabular-nums">{tp("admin.forms.peopleN", n, { n })}</span>
        <ChevronDown size={18} aria-hidden className={`hidden text-mist transition-transform md:block ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="grid gap-5 border-t border-line px-4 py-4 md:px-5">
          {/* the lead: phone and Telegram, each with a copy button */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-[14px]">
            <span className="text-mist">{t("admin.teams.registeredAt", { when: time(x.createdAt) })}</span>
            {phone && (
              <span className="flex items-center gap-1">
                <PhoneText phone={phone} />
                <CopyIcon label={t("admin.forms.copyPhone")} onClick={() => copy(phone)} />
              </span>
            )}
            {tg && (
              <span className="flex items-center gap-1">
                <a className="inline-flex items-center gap-1 font-medium text-sky underline-offset-4 hover:underline" href={`https://t.me/${tg}`} target="_blank" rel="noreferrer">
                  @{tg} <ExternalLink size={13} aria-hidden />
                </a>
                <CopyIcon label={t("admin.forms.copyTg")} onClick={() => copy(`@${tg}`)} />
              </span>
            )}
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold">{t("admin.forms.members")}</h3>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={`${btn.sm} border border-line text-ink hover:bg-tint`} onClick={() => copy(x.people.filter((m) => m.username).map((m) => `@${m.username}`).join(" "))}>
                  <Copy size={13} aria-hidden /> {t("admin.teams.copyAll")}
                </button>
                <button type="button" className={`${btn.sm} border border-line text-ink hover:bg-tint`} onClick={() => copy(teamText())}>
                  <Copy size={13} aria-hidden /> {t("admin.forms.copyTeam")}
                </button>
              </div>
            </div>
            <ul className="divide-y divide-line/60 rounded-lg border border-line text-[14px]">
              {x.people.map((m) => (
                <li key={m.id} className="grid items-center gap-x-4 gap-y-1 px-3 py-2 sm:grid-cols-[1.4fr_1fr_1fr]">
                  <span className="font-medium">
                    {m.name || "—"}
                    {m.isLead && <span className="ml-2 text-[12px] font-semibold text-sky">{t("admin.forms.leadMark")}</span>}
                  </span>
                  <span className="flex min-h-9 items-center gap-1">
                    {m.username ? (
                      <>
                        <a className="text-sky underline-offset-4 hover:underline" href={`https://t.me/${m.username}`} target="_blank" rel="noreferrer">
                          @{m.username}
                        </a>
                        <CopyIcon label={t("admin.forms.copyTg")} onClick={() => copy(`@${m.username}`)} />
                      </>
                    ) : (
                      <span className="text-mist">{t("admin.teams.noUsername")}</span>
                    )}
                  </span>
                  <span className={`flex items-center gap-1 text-[13px] ${m.confirmedAt ? "text-good" : "text-mist"}`}>
                    {m.confirmedAt && <Check size={13} aria-hidden />}
                    {m.confirmedAt ? t("admin.teams.memberConfirmed") : t("admin.teams.memberNotConfirmed")}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid gap-1 text-[14px]">
            {x.contact && normTg(x.contact) !== tg && (
              <div>
                <span className="text-mist">{t("app.hack.contact")}: </span>
                <span className="break-words">{x.contact}</span>
              </div>
            )}
            {x.github && (
              <div>
                <span className="text-mist">GitHub: </span>
                <span className="break-words">{x.github}</span>
              </div>
            )}
            {x.portfolio && (
              <div>
                <span className="text-mist">{t("app.hack.portfolio")}: </span>
                <span className="break-words">{x.portfolio}</span>
              </div>
            )}
            {x.motivation && (
              <div>
                <h3 className="text-[15px] font-semibold">{t("admin.teams.why")}</h3>
                <p className="mt-1 whitespace-pre-wrap text-mist">{x.motivation}</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4">
            {x.confirmCode && (
              <button
                type="button"
                onClick={() => copy(`${lumora.links.bot}?start=t_${x.confirmCode}`)}
                className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-sky hover:underline md:min-h-8"
              >
                <Copy size={13} /> {t("admin.teams.copyLink")}
              </button>
            )}
            <TeamActions team={x} />
          </div>
        </div>
      )}
    </li>
  );
}
