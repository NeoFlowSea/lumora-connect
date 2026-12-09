import { useEffect, useState } from "react";
import { Link2, Plus, X } from "lucide-react";
import { judging, type ProjectLink } from "../../api/judging";
import { useAction, useApi } from "../../api/hooks";
import { ErrorNote, Input, Spinner, Textarea } from "../../components/form";
import { btn, useToast } from "../../components/ui";
import { fmtDate, t, useLang } from "../../i18n";

/* A team's project for the judges: up to 5 links (GitHub, Google Drive, a demo, slides) and a short
   note. Any member can change them until the organizers close sending (supabase/migrations/0009). */

const MAX = 5;
const isUrl = (v: string) => /^https?:\/\/\S+$/i.test(v.trim());

export function ProjectLinks({ teamId }: { teamId: string }) {
  useLang();
  const toast = useToast();
  const sub = useApi(() => judging.submission(teamId), [teamId]);
  const [rows, setRows] = useState<ProjectLink[]>([{ label: "GitHub", url: "" }]);
  const [note, setNote] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded || !sub.data) return;
    setRows(sub.data.links.length ? sub.data.links : [{ label: "GitHub", url: "" }]);
    setNote(sub.data.note);
    setLoaded(true);
  }, [sub.data, loaded]);

  const save = useAction(async () => {
    await judging.submit(teamId, rows.filter((r) => r.url.trim()).map((r) => ({ label: r.label.trim(), url: r.url.trim() })), note.trim());
    sub.reload();
    return true;
  });

  if (sub.data === null) return null; // not in this team
  const closed = !!sub.data?.closed;
  const bad = rows.some((r) => r.url.trim() && !isUrl(r.url));

  return (
    <div className="mt-4 grid gap-3 border-t border-line pt-4">
      <div>
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          <Link2 size={16} aria-hidden className="text-sky" /> {t("app.project.title")}
        </p>
        <p className="mt-1 text-[13px] text-mist">{closed ? t("app.project.closed") : t("app.project.lead")}</p>
        {sub.data?.sentAt && <p className="mt-1 text-[12px] text-mist">{t("app.project.sent", { when: fmtDate(new Date(sub.data.sentAt), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}</p>}
      </div>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-2">
          <Input aria-label={t("app.project.label")} value={r.label} disabled={closed} maxLength={40} onChange={(e) => setRows((x) => x.map((y, k) => (k === i ? { ...y, label: e.target.value } : y)))} placeholder={t("app.project.labelHint")} />
          <Input
            aria-label={t("app.project.url")}
            type="url"
            inputMode="url"
            value={r.url}
            disabled={closed}
            onChange={(e) => setRows((x) => x.map((y, k) => (k === i ? { ...y, url: e.target.value } : y)))}
            placeholder="https://github.com/…"
          />
          <button
            type="button"
            disabled={closed || rows.length === 1}
            onClick={() => setRows((x) => x.filter((_, k) => k !== i))}
            aria-label={t("app.project.remove")}
            className="grid h-11 w-11 place-items-center rounded-lg text-mist hover:bg-tint hover:text-ink disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </div>
      ))}
      {!closed && rows.length < MAX && (
        <button type="button" onClick={() => setRows((x) => [...x, { label: x.length === 1 ? "Google Drive" : "", url: "" }])} className={`${btn.ghost} w-fit`}>
          <Plus size={15} aria-hidden /> {t("app.project.add")}
        </button>
      )}
      <Textarea value={note} disabled={closed} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} placeholder={t("app.project.noteHint")} aria-label={t("app.project.note")} />
      {bad && <p className="text-[13px] text-bad-ink">{t("app.project.badUrl")}</p>}
      <ErrorNote>{save.error}</ErrorNote>
      {!closed && (
        <button
          type="button"
          disabled={save.pending || bad}
          onClick={async () => {
            if (await save.run()) toast(t("app.project.saved"));
          }}
          className={`${btn.secondary} w-fit disabled:opacity-60`}
        >
          {save.pending && <Spinner />} {t("app.project.save")}
        </button>
      )}
    </div>
  );
}
