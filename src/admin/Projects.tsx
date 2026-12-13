import { useEffect, useState } from "react";
import { Copy, ExternalLink, FolderGit2, Presentation } from "lucide-react";
import { judging, normName, sendOrder, type SendInfo } from "../api/judging";
import { projects, type AdminProject } from "../api/projects";
import { useAction, useApi } from "../api/hooks";
import { Card, Empty, ErrorNote, Select, Skeleton, Spinner, Textarea } from "../components/form";
import { SendLine, TeamSearch } from "./Judging";
import { Pill, btn, useToast } from "../components/ui";
import { cityLabel, fmtDate, t, useLang } from "../i18n";

/* #/admin/projects: projects sent by team leads through the link #/submit/<event id>.
   Admins and judges see every project of the event: team name as the lead typed it, description,
   project link, presentation (file or link) and who sent it. The link to share with team leads is
   at the top, with the switch that opens or closes sending for the event (admins; judges see it).
   Database side: supabase/migrations/0031, 0032 (adm_projects, adm_projects_open, ev_set_flag). */

const REFRESH_MS = 20000;

export function Projects({ canSwitch }: { canSwitch: boolean }) {
  useLang();
  const events = useApi(() => judging.events(), []);
  const [hid, setHid] = useState("");
  useEffect(() => {
    if (!hid && events.data?.length) {
      const today = new Date().toISOString().slice(0, 10);
      const pick = events.data.find((e) => e.start.slice(0, 10) === today) ?? events.data.find((e) => e.start.slice(0, 10) > today) ?? events.data[events.data.length - 1];
      setHid(pick.id);
    }
  }, [events.data, hid]);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="flex items-center gap-2 text-[clamp(22px,3vw,30px)]">
          <FolderGit2 size={24} aria-hidden className="text-sky" /> {t("admin.projects.title")}
        </h1>
        <p className="mt-1 max-w-[70ch] text-[14px] text-mist">{t("admin.projects.lead")}</p>
      </div>
      {events.loading && !events.data ? (
        <Skeleton rows={2} className="h-24" />
      ) : events.error ? (
        <ErrorNote>{events.error}</ErrorNote>
      ) : !events.data?.length ? (
        <Empty icon={<FolderGit2 size={20} />} title={t("admin.projects.noEvents")} />
      ) : (
        <>
          {events.data.length > 1 && (
            <div className="max-w-[460px]">
              <Select
                aria-label={t("admin.projects.event")}
                value={hid}
                onChange={(e) => setHid(e.target.value)}
                options={events.data.map((e) => ({
                  value: e.id,
                  label: [e.title, e.city ? cityLabel(e.city) : "", e.start ? fmtDate(`${e.start.slice(0, 10)}T12:00`, { day: "numeric", month: "short" }) : ""].filter(Boolean).join(" · "),
                }))}
              />
            </div>
          )}
          {hid && <EventProjects key={hid} hid={hid} canSwitch={canSwitch} />}
        </>
      )}
    </div>
  );
}

function submitLink(hid: string) {
  return `${window.location.origin}${window.location.pathname}#/submit/${hid}`;
}

function EventProjects({ hid, canSwitch }: { hid: string; canSwitch: boolean }) {
  const list = useApi(() => projects.forAdmin(hid), [hid]);
  const isOpen = useApi(() => projects.isOpen(hid), [hid]);
  const [q, setQ] = useState("");
  const toggle = useAction(async () => {
    await projects.setOpen(hid, !isOpen.data);
    isOpen.reload();
  });
  const toast = useToast();
  const link = submitLink(hid);
  const { reload } = list;
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) reload();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [reload]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast(t("admin.projects.copied"));
    } catch {
      /* clipboard blocked: the link is on screen to select by hand */
    }
  }

  const items = list.data ?? [];
  const withSlides = items.filter((p) => p.slidesPath || p.slidesUrl).length;
  const sends = sendOrder(items, (p) => p.id, (p) => p.teamName, (p) => p.createdAt);
  const needle = normName(q);
  const shown = needle ? items.filter((p) => normName(p.teamName).includes(needle) || normName(p.by).includes(needle)) : items;

  return (
    <div className="grid gap-5">
      <Card className="p-4">
        <p className="text-[13px] font-medium text-mist">{t("admin.projects.link")}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 select-all break-all rounded-lg bg-paper px-3 py-2 text-[13px] text-ink">{link}</code>
          <button type="button" onClick={copy} className={btn.ghost}>
            <Copy size={16} aria-hidden /> {t("admin.projects.copy")}
          </button>
        </div>
        <p className="mt-2 text-[12px] text-mist">{t("admin.projects.linkHint")}</p>
        {isOpen.data !== undefined && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <Pill tone={isOpen.data ? "good" : "line"}>{isOpen.data ? t("admin.projects.open") : t("admin.projects.closed")}</Pill>
            {canSwitch && (
              <button type="button" onClick={() => toggle.run()} disabled={toggle.pending} className={isOpen.data ? btn.ghost : btn.primary}>
                {toggle.pending && <Spinner />} {isOpen.data ? t("admin.projects.closeBtn") : t("admin.projects.openBtn")}
              </button>
            )}
            {!isOpen.data && <p className="w-full text-[12px] text-mist">{t("admin.projects.closedHint")}</p>}
            <ErrorNote>{toggle.error}</ErrorNote>
          </div>
        )}
      </Card>

      <TeamOrder hid={hid} canEdit={canSwitch} onSaved={list.reload} />

      {list.loading && !list.data ? (
        <Skeleton rows={3} className="h-28" />
      ) : list.error ? (
        <ErrorNote>{list.error}</ErrorNote>
      ) : !items.length ? (
        <Empty icon={<FolderGit2 size={20} />} title={t("admin.projects.empty")} text={t("admin.projects.emptyText")} />
      ) : (
        <>
          <p className="text-[14px] text-mist">{t("admin.projects.count", { n: items.length, s: withSlides })}</p>
          <TeamSearch value={q} onChange={setQ} />
          {!shown.length ? (
            <p className="text-[14px] text-mist">{t("admin.judge.nothingFound")}</p>
          ) : (
            <ul className="grid gap-3">
              {shown.map((p) => (
                <li key={p.id}>
                  <ProjectCard p={p} send={sends.get(p.id)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/* the organizers' order of teams (one per line, other spellings after "|"): judges and this page
   list projects in it, the rest after */
function TeamOrder({ hid, canEdit, onSaved }: { hid: string; canEdit: boolean; onSaved: () => void }) {
  const order = useApi(() => projects.teamOrder(hid), [hid]);
  const toast = useToast();
  const [text, setText] = useState<string | null>(null);
  const value = text ?? (order.data ?? []).join("\n");
  const save = useAction(async () => {
    await projects.setTeamOrder(hid, value.split("\n").map((s) => s.trim()).filter(Boolean));
    setText(null);
    order.reload();
    onSaved();
    toast(t("admin.projects.orderSaved"));
  });
  const n = (order.data ?? []).length;
  return (
    <details className="rounded-xl border border-line bg-surface p-4">
      <summary className="min-h-11 cursor-pointer content-center text-[15px] font-semibold text-ink">
        {t("admin.projects.order")} <span className="font-normal text-mist">· {n ? t("admin.projects.orderCount", { n }) : t("admin.projects.orderNone")}</span>
      </summary>
      <p className="mt-2 text-[13px] text-mist">{t("admin.projects.orderHint")}</p>
      <Textarea className="mt-3 font-mono text-[13px]" rows={10} value={value} readOnly={!canEdit} onChange={(e) => setText(e.target.value)} aria-label={t("admin.projects.order")} />
      <ErrorNote>{save.error}</ErrorNote>
      {canEdit && (
        <button type="button" onClick={() => save.run()} disabled={save.pending || text === null} className={`${btn.primary} mt-3 disabled:opacity-60`}>
          {save.pending && <Spinner />} {t("admin.projects.orderSave")}
        </button>
      )}
    </details>
  );
}

function ProjectCard({ p, send }: { p: AdminProject; send: SendInfo | undefined }) {
  const open = useAction(async () => {
    const url = await projects.fileLink(p.slidesPath);
    window.open(url, "_blank", "noopener");
  });
  const linkCls = "inline-flex min-h-9 items-center gap-1.5 break-all font-semibold text-sky underline-offset-4 hover:underline";
  return (
    <Card className="p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-[18px] text-ink">{p.teamName}</h2>
      </div>
      <div className="mt-1">
        <SendLine info={send} at={p.createdAt} />
      </div>
      {p.description && <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed text-ink/90">{p.description}</p>}
      <div className="mt-3 grid gap-1 text-[14px]">
        <a href={p.projectUrl} target="_blank" rel="noopener noreferrer" className={linkCls}>
          <FolderGit2 size={15} className="shrink-0" aria-hidden /> {p.projectUrl} <ExternalLink size={13} className="shrink-0" aria-hidden />
        </a>
        {p.slidesPath && (
          <button type="button" onClick={() => open.run()} disabled={open.pending} className={`${linkCls} text-left`}>
            {open.pending ? <Spinner /> : <Presentation size={15} className="shrink-0" aria-hidden />} {p.slidesName || t("admin.projects.slides")}
          </button>
        )}
        {p.slidesUrl && (
          <a href={p.slidesUrl} target="_blank" rel="noopener noreferrer" className={linkCls}>
            <Presentation size={15} className="shrink-0" aria-hidden /> {p.slidesUrl} <ExternalLink size={13} className="shrink-0" aria-hidden />
          </a>
        )}
        {!p.slidesPath && !p.slidesUrl && (
          <span className="inline-flex min-h-9 items-center gap-1.5 text-mist">
            <Presentation size={15} aria-hidden /> {t("admin.projects.noSlides")}
          </span>
        )}
      </div>
      <ErrorNote>{open.error}</ErrorNote>
      <p className="mt-3 text-[12px] text-mist">
        {[
          t("admin.projects.by", { name: p.by || "—" }),
          p.tg ? `@${p.tg}` : p.email ?? "",
          p.updatedAt.slice(0, 16) !== p.createdAt.slice(0, 16) ? t("admin.projects.updated", { date: fmtDate(p.updatedAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }) : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </Card>
  );
}
