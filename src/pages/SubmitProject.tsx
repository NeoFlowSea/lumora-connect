import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, ExternalLink, FileUp, Link2, Pencil, Presentation } from "lucide-react";
import { projects, SLIDES_MAX_MB, type Project, type ProjectEvent } from "../api/projects";
import { useAction, useApi, useSession } from "../api/hooks";
import { Card, ErrorNote, Field, Input, Skeleton, Spinner, Textarea } from "../components/form";
import { btn } from "../components/ui";
import { Segmented } from "../onboarding/fields";
import { cityLabel, fmtDate, t, useLang } from "../i18n";
import { go } from "../lib/router";

/* #/submit and #/submit/<event id>: a team lead sends the team's project.
   App sends a visitor who is not signed in to the sign-in page and back here. The lead types the
   team name (there is no list of teams to pick from, so nobody can send into another team's card),
   a short description, the link to the code and the presentation as a file or a link.
   One project per account per event; it can be edited until the organizers close sending.
   Database side: supabase/migrations/0031. */

export function SubmitProject({ eventId }: { eventId?: string }) {
  useLang();
  const user = useSession();
  const events = useApi(() => projects.events(), []);
  const list = events.data ?? [];
  const fromLink = eventId ? list.find((e) => e.id === eventId) : undefined;
  const [picked, setPicked] = useState("");
  const ev = fromLink ?? list.find((e) => e.id === picked) ?? (list.length === 1 && !eventId ? list[0] : undefined);

  if (!user) return <Wrap><Skeleton rows={2} /></Wrap>;

  return (
    <Wrap>
      <h1 className="text-[clamp(28px,4vw,38px)] tracking-[-0.02em]">{t("app.submit.title")}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-mist">{t("app.submit.lead")}</p>

      <div className="mt-8">
        {events.loading && !events.data ? (
          <Skeleton rows={2} />
        ) : events.error ? (
          <ErrorNote>{events.error}</ErrorNote>
        ) : !list.length ? (
          <Card className="p-5 text-[15px] text-mist">{t("app.submit.noEvents")}</Card>
        ) : ev ? (
          <EventBlock key={ev.id} ev={ev} canChange={!fromLink && list.length > 1} onChange={() => setPicked("")} />
        ) : (
          <>
            {eventId && <p className="mb-4 rounded-lg bg-tint px-4 py-3 text-[14px] text-ink">{t("app.submit.linkClosed")}</p>}
            <p className="mb-3 text-[15px] font-semibold text-ink">{t("app.submit.pickEvent")}</p>
            <div className="grid gap-2">
              {list.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => {
                    setPicked(e.id);
                    if (eventId) go("#/submit");
                  }}
                  className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left transition-colors hover:border-sky hover:bg-tint-2"
                >
                  <span className="min-w-0">
                    <span className="block text-[16px] font-semibold text-ink">{e.city ? cityLabel(e.city) : e.title}</span>
                    <span className="block truncate text-[13px] text-mist">{eventLine(e)}</span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </Wrap>
  );
}

function Wrap({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-[640px] px-5 pb-20 pt-8 md:pt-14">{children}</div>;
}

function eventLine(e: ProjectEvent) {
  return [e.title, e.start ? fmtDate(`${e.start.slice(0, 10)}T12:00`, { day: "numeric", month: "long" }) : ""].filter(Boolean).join(" · ");
}

function EventBlock({ ev, canChange, onChange }: { ev: ProjectEvent; canChange: boolean; onChange: () => void }) {
  const mine = useApi(() => projects.mine(ev.id), [ev.id]);
  const [saved, setSaved] = useState<Project | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const current = saved !== undefined ? saved : mine.data;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3">
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-mist">{t("app.submit.event")}</p>
          <p className="truncate text-[15px] font-semibold text-ink">{eventLine(ev)}</p>
        </div>
        {canChange && (
          <button type="button" onClick={onChange} className={`${btn.sm} text-sky hover:bg-tint`}>
            {t("app.submit.changeEvent")}
          </button>
        )}
      </div>

      {mine.loading && mine.data === undefined && saved === undefined ? (
        <Skeleton rows={3} className="h-14" />
      ) : mine.error && saved === undefined ? (
        <ErrorNote>{mine.error}</ErrorNote>
      ) : current && !editing ? (
        <Sent p={current} onEdit={() => setEditing(true)} />
      ) : (
        <ProjectForm
          hid={ev.id}
          initial={current ?? null}
          onSaved={(p) => {
            setSaved(p);
            setEditing(false);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onCancel={current ? () => setEditing(false) : undefined}
        />
      )}
    </div>
  );
}

function Sent({ p, onEdit }: { p: Project; onEdit: () => void }) {
  const open = useAction(async () => {
    const url = await projects.fileLink(p.slidesPath);
    window.open(url, "_blank", "noopener");
  });
  const hasSlides = !!(p.slidesUrl || p.slidesPath);
  return (
    <Card className="p-5">
      <p className="flex items-center gap-2 text-[17px] font-semibold text-go">
        <CheckCircle2 size={20} aria-hidden /> {t("app.submit.sent")}
      </p>
      <p className="mt-1 text-[13px] text-mist">{t("app.submit.sentAt", { date: fmtDate(p.updatedAt, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) })}</p>
      <dl className="mt-5 grid gap-4 text-[15px]">
        <Row label={t("app.submit.teamName")}>{p.teamName}</Row>
        {p.description && <Row label={t("app.submit.description")}><span className="whitespace-pre-line">{p.description}</span></Row>}
        <Row label={t("app.submit.projectUrl")}>
          <a href={p.projectUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all font-semibold text-sky underline-offset-4 hover:underline">
            {p.projectUrl} <ExternalLink size={14} className="shrink-0" />
          </a>
        </Row>
        <Row label={t("app.submit.slides")}>
          {p.slidesPath ? (
            <button type="button" onClick={() => open.run()} disabled={open.pending} className="inline-flex items-center gap-1.5 break-all text-left font-semibold text-sky underline-offset-4 hover:underline">
              {open.pending ? <Spinner /> : <Presentation size={15} className="shrink-0" />} {p.slidesName || t("app.submit.file")}
            </button>
          ) : p.slidesUrl ? (
            <a href={p.slidesUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all font-semibold text-sky underline-offset-4 hover:underline">
              {p.slidesUrl} <ExternalLink size={14} className="shrink-0" />
            </a>
          ) : (
            <span className="text-mist">{t("app.submit.noSlides")}</span>
          )}
        </Row>
      </dl>
      <ErrorNote>{open.error}</ErrorNote>
      {!hasSlides && <p className="mt-4 rounded-lg bg-tint px-4 py-3 text-[14px] text-ink">{t("app.submit.addSlidesLater")}</p>}
      <button type="button" onClick={onEdit} className={`${btn.ghost} mt-5`}>
        <Pencil size={16} aria-hidden /> {t("app.submit.edit")}
      </button>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-[13px] font-medium text-mist">{label}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}

type SlidesMode = "file" | "link";

function ProjectForm({ hid, initial, onSaved, onCancel }: { hid: string; initial: Project | null; onSaved: (p: Project) => void; onCancel?: () => void }) {
  const user = useSession();
  const [f, setF] = useState({
    teamName: initial?.teamName ?? "",
    description: initial?.description ?? "",
    projectUrl: initial?.projectUrl ?? "",
    slidesUrl: initial?.slidesUrl ?? "",
  });
  const [mode, setMode] = useState<SlidesMode>(initial?.slidesUrl ? "link" : "file");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [stage, setStage] = useState<"" | "upload" | "save">("");
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));

  // a stored file stays unless the lead picks another one or switches to a link
  const keptFile = mode === "file" && !file && initial?.slidesPath ? { path: initial.slidesPath, name: initial.slidesName } : null;

  const save = useAction(async () => {
    let slidesPath = keptFile?.path ?? "";
    let slidesName = keptFile?.name ?? "";
    if (mode === "file" && file) {
      if (!user) throw new Error(t("api.signInFirst"));
      setStage("upload");
      slidesPath = await projects.upload(user.id, hid, file);
      slidesName = file.name;
    }
    setStage("save");
    return projects.submit(hid, {
      teamName: f.teamName,
      description: f.description,
      projectUrl: withScheme(f.projectUrl),
      slidesUrl: mode === "link" ? withScheme(f.slidesUrl) : "",
      slidesPath: mode === "file" ? slidesPath : "",
      slidesName: mode === "file" ? slidesName : "",
    });
  });

  useEffect(() => {
    if (!save.pending) setStage("");
  }, [save.pending]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const p = await save.run();
    if (p) onSaved(p);
  }

  function pickFile(list: FileList | null) {
    const picked = list?.[0] ?? null;
    if (!picked) return;
    const bad = projects.checkFile(picked);
    setFileError(bad);
    setFile(bad ? null : picked);
    if (bad && fileRef.current) fileRef.current.value = "";
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <Field label={t("app.submit.teamName")} hint={t("app.submit.teamNameHint")}>
        <Input required maxLength={80} value={f.teamName} onChange={(e) => set("teamName")(e.target.value)} placeholder={t("app.submit.teamNamePh")} />
      </Field>
      <Field label={t("app.submit.description")}>
        <Textarea rows={5} maxLength={2000} value={f.description} onChange={(e) => set("description")(e.target.value)} placeholder={t("app.submit.descriptionPh")} />
      </Field>
      <Field label={t("app.submit.projectUrl")} hint={t("app.submit.projectUrlHint")}>
        <Input required inputMode="url" autoComplete="url" maxLength={500} value={f.projectUrl} onChange={(e) => set("projectUrl")(e.target.value)} placeholder="https://github.com/..." />
      </Field>

      <div className="grid gap-2">
        <span className="text-[13px] font-medium text-mist">{t("app.submit.slides")}</span>
        <Segmented
          label={t("app.submit.slides")}
          value={mode}
          onChange={setMode}
          options={[
            { value: "file", label: t("app.submit.slidesFile") },
            { value: "link", label: t("app.submit.slidesLink") },
          ]}
        />
        {mode === "file" ? (
          <div className="grid gap-2">
            <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line bg-paper/60 px-4 py-3 text-[15px] transition-colors hover:border-sky hover:bg-tint-2">
              <FileUp size={20} className="shrink-0 text-sky" aria-hidden />
              <span className="min-w-0 flex-1 break-all text-ink">
                {file ? file.name : keptFile ? keptFile.name || t("app.submit.file") : t("app.submit.chooseFile")}
              </span>
              {(file || keptFile) && <span className="shrink-0 text-[13px] font-semibold text-sky">{t("app.submit.replace")}</span>}
              <input ref={fileRef} type="file" accept=".pdf,.ppt,.pptx,.key,.odp" className="sr-only" onChange={(e) => pickFile(e.target.files)} />
            </label>
            <span className="text-[12px] text-mist">{t("app.submit.fileHint", { mb: SLIDES_MAX_MB })}</span>
            {fileError && <ErrorNote>{fileError}</ErrorNote>}
          </div>
        ) : (
          <div className="grid gap-1.5">
            <div className="relative">
              <Link2 size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist" aria-hidden />
              <Input
                inputMode="url"
                maxLength={500}
                aria-label={t("app.submit.slidesLink")}
                value={f.slidesUrl}
                onChange={(e) => set("slidesUrl")(e.target.value)}
                placeholder="https://docs.google.com/presentation/..."
                className="pl-9"
              />
            </div>
            <span className="text-[12px] text-mist">{t("app.submit.linkHint")}</span>
          </div>
        )}
        <span className="text-[12px] text-mist">{t("app.submit.slidesLater")}</span>
      </div>

      <ErrorNote>{save.error}</ErrorNote>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={save.pending} className={btn.primary}>
          {save.pending && <Spinner />}
          {stage === "upload" ? t("app.submit.uploading") : initial ? t("app.submit.saveChanges") : t("app.submit.send")}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={save.pending} className={btn.ghost}>
            {t("app.submit.cancel")}
          </button>
        )}
      </div>
    </form>
  );
}

/** "github.com/x" becomes "https://github.com/x"; an empty value stays empty */
function withScheme(v: string) {
  const s = v.trim();
  if (!s) return "";
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}
