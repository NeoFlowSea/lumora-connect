import type { PlatformUser } from "../api/forms";
import { cityLabel, fmtDate, t } from "../i18n";

/* Export of the Google Form answers for one region (or all): one row per person, teams in the order
   they applied, the lead first. Word (.docx, a real table, landscape) or CSV for Excel. Repeated and
   test answers are left out by the caller. The docx library loads only when Word is chosen. */

export type ExportPerson = { name: string; phone: string; tg: string; lead: boolean; platform: PlatformUser | null };
export type ExportTeam = { city: string; team: string; submittedAt: string | null; people: ExportPerson[] };

const FILE: Record<string, string> = {
  all: "all",
  "r-tashkent-2026-12": "tashkent",
  "r-namangan-2026-12": "namangan",
  "r-surkhandarya-2026-12": "surkhandarya",
};

function platformText(p: ExportPerson): string {
  if (!p.platform) return "";
  return p.platform.team ? t("admin.forms.x.inTeam", { team: p.platform.team }) : t("admin.forms.hasAccount");
}

function table(teams: ExportTeam[], withCity: boolean): string[][] {
  const head = [
    "№",
    ...(withCity ? [t("admin.forms.col.city")] : []),
    t("admin.forms.x.team"),
    t("admin.forms.x.person"),
    t("admin.forms.x.role"),
    t("admin.forms.x.phone"),
    "Telegram",
    t("admin.forms.x.platform"),
  ];
  const rows: string[][] = [head];
  teams.forEach((tm, i) =>
    tm.people.forEach((p, j) =>
      rows.push([
        j === 0 ? String(i + 1) : "",
        ...(withCity ? [j === 0 ? cityLabel(tm.city) : ""] : []),
        j === 0 ? tm.team || t("admin.forms.noTeam") : "",
        p.name || "—",
        p.lead ? t("admin.forms.leadMark") : t("admin.forms.x.member"),
        p.phone,
        p.tg ? `@${p.tg}` : "",
        platformText(p),
      ]),
    ),
  );
  return rows;
}

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function exportRegion(kind: "docx" | "csv", id: string, cities: { id: string; city: string }[], teams: ExportTeam[]) {
  const sorted = [...teams].sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));
  const region = id === "all" ? t("admin.forms.allCities") : cityLabel(cities.find((c) => c.id === id)?.city ?? "");
  const rows = table(sorted, id === "all");
  const people = sorted.reduce((s, tm) => s + tm.people.length, 0);
  const name = `lumora-13-december-${FILE[id] ?? id}`;

  if (kind === "csv") {
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    save(new Blob(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }), `${name}.csv`);
    return;
  }

  const d = await import("docx");
  const border = { style: d.BorderStyle.SINGLE, size: 4, color: "C9D3EA" };
  const borders = { top: border, bottom: border, left: border, right: border };
  const doc = new d.Document({
    styles: { default: { document: { run: { font: "Calibri", size: 20 } } } },
    sections: [
      {
        properties: { page: { size: { orientation: d.PageOrientation.LANDSCAPE }, margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
        children: [
          new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, children: [new d.TextRun({ text: `Lumora IT Case · 13.12.2026 · ${region}`, bold: true })] }),
          new d.Paragraph({
            spacing: { after: 200 },
            children: [
              new d.TextRun({
                text: t("admin.forms.x.summary", { teams: sorted.length, people, date: fmtDate(new Date().toISOString(), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) }),
                color: "5B6B8C",
              }),
            ],
          }),
          new d.Table({
            width: { size: 100, type: d.WidthType.PERCENTAGE },
            rows: rows.map(
              (r, i) =>
                new d.TableRow({
                  tableHeader: i === 0,
                  children: r.map(
                    (v) =>
                      new d.TableCell({
                        borders,
                        shading: i === 0 ? { type: d.ShadingType.CLEAR, fill: "E8EEFC", color: "auto" } : undefined,
                        margins: { top: 60, bottom: 60, left: 100, right: 100 },
                        children: [new d.Paragraph({ children: [new d.TextRun({ text: v, bold: i === 0 || (r[0] !== "" && v === r[id === "all" ? 2 : 1]) })] })],
                      }),
                  ),
                }),
            ),
          }),
        ],
      },
    ],
  });
  save(await d.Packer.toBlob(doc), `${name}.docx`);
}
