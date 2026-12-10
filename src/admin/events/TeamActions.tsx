import { useState } from "react";
import { Copy, ExternalLink, Info, Link2, Send, Trash2 } from "lucide-react";
import type { TeamWithLead } from "../../api";
import { staff } from "../../api/staff";
import { judging } from "../../api/judging";
import { useAction, useApi, useSession } from "../../api/hooks";
import type { AdminProfile } from "../../api/types";
import { ErrorNote, Spinner, Textarea } from "../../components/form";
import { Modal, Pill, btn, useToast } from "../../components/ui";
import { lumora } from "../../content/lumora";
import { fmtDate, t, trackLabel } from "../../i18n";

/* Per-team tools on the admin teams page:
   - Details: everyone in the team with their Telegram @username (copy one or all), contacts,
     the confirmation link and the project links.
   - Remove (super admins only): take the team out of the event, either telling its members in
     Telegram that they did not pass the selection, or silently (supabase/migrations/0011). */

const smallBtn = `${btn.sm} min-h-11 border border-line hover:border-sky hover:bg-tint md:min-h-9`;

export function TeamActions({ team }: { team: TeamWithLead }) {
  const me = useSession();
  const isSuper = me?.kind === "admin" && (me as AdminProfile).level === "super";
  const [open, setOpen] = useState<"details" | "remove" | null>(null);

  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => setOpen("details")} className={smallBtn}>
          <Info size={14} aria-hidden /> {t("admin.teams.details")}
        </button>
        {isSuper && (
          <button type="button" onClick={() => setOpen("remove")} className={`${smallBtn} text-bad-ink hover:border-bad hover:bg-bad/10`}>
            <Trash2 size={14} aria-hidden /> {t("admin.teams.remove")}
          </button>
        )}
      </div>
      <Modal open={open === "details"} onClose={() => setOpen(null)} wide>
        {open === "details" && <Details team={team} onClose={() => setOpen(null)} />}
      </Modal>
      <Modal open={open === "remove"} onClose={() => setOpen(null)}>
        {open === "remove" && <Remove team={team} onClose={() => setOpen(null)} />}
      </Modal>
    </>
  );
}

function useCopy() {
  const toast = useToast();
  return async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(t("admin.teams.copied", { text: text.length > 40 ? `${text.slice(0, 40)}…` : text }));
    } catch {
      /* clipboard blocked: the text is on screen to select by hand */
    }
  };
}

function Details({ team, onClose }: { team: TeamWithLead; onClose: () => void }) {
  const copy = useCopy();
  const sub = useApi(() => judging.submission(team.id), [team.id]);
  const people = team.people;
  const usernames = people.filter((m) => m.username).map((m) => `@${m.username}`);
  const confirmLink = team.confirmCode ? `${lumora.links.bot}?start=t_${team.confirmCode}` : "";
  const info: [string, string][] = (
    [
      [t("app.hack.contact"), team.contact],
      [t("app.hack.phone"), team.phone],
      ["GitHub", team.github],
      [t("app.hack.portfolio"), team.portfolio],
      [t("admin.teams.why"), team.motivation],
    ] as [string, string][]
  ).filter(([, v]) => !!v);

  return (
    <div className="grid gap-5">
      <div>
        <h2 className="break-words text-[22px]">{team.teamName}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-mist">
          {team.confirmedAt ? <Pill tone="good">{t("admin.teams.stConfirmed")}</Pill> : team.confirmRequestedAt ? <Pill tone="line">{t("admin.teams.stAsked")}</Pill> : <Pill tone="line">{t("admin.teams.stRegistered")}</Pill>}
          {team.track && <Pill tone="tint">{trackLabel(team.track)}</Pill>}
          {team.mergeOk && <Pill tone="blue">{t("admin.teams.stMerge")}</Pill>}
          <span>{t("admin.teams.registeredAt", { when: fmtDate(new Date(team.createdAt), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}</span>
        </div>
      </div>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px]">{t("admin.teams.people", { n: people.length })}</h3>
          {usernames.length > 0 && (
            <button type="button" onClick={() => copy(usernames.join(" "))} className={smallBtn}>
              <Copy size={14} aria-hidden /> {t("admin.teams.copyAll")}
            </button>
          )}
        </div>
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
          {people.map((m) => (
            <li key={m.id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[14px] font-semibold">
                  {m.name || "—"} {m.isLead && <span className="text-[12px] font-normal text-sky">{t("admin.teams.lead")}</span>}
                </span>
                <span className="block text-[12px] text-mist">
                  {m.confirmedAt ? t("admin.teams.memberConfirmed") : t("admin.teams.memberNotConfirmed")}
                  {m.userId ? ` · ${t("admin.teams.hasAccount")}` : ""}
                </span>
              </span>
              {m.username ? (
                <span className="flex items-center gap-1">
                  <button type="button" onClick={() => copy(`@${m.username}`)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 font-mono text-[13px] text-ink hover:bg-tint md:min-h-8" title={t("admin.teams.copy")}>
                    @{m.username} <Copy size={13} aria-hidden className="text-mist" />
                  </button>
                  <a href={`https://t.me/${m.username}`} target="_blank" rel="noopener noreferrer" aria-label={t("admin.teams.openTg", { u: m.username })} className="grid h-11 w-11 place-items-center rounded-lg text-sky hover:bg-tint md:h-8 md:w-8">
                    <Send size={14} aria-hidden />
                  </a>
                </span>
              ) : (
                <span className="text-[12px] text-mist">{t("admin.teams.noUsername")}</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {info.length > 0 && (
        <section>
          <h3 className="text-[15px]">{t("admin.teams.application")}</h3>
          <dl className="mt-2 grid gap-2 text-[14px]">
            {info.map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-[12px] text-mist">{k}</dt>
                <dd className="flex items-start gap-2 break-words">
                  <span className="min-w-0 flex-1 whitespace-pre-line">{v}</span>
                  <button type="button" onClick={() => copy(v)} aria-label={t("admin.teams.copy")} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-mist hover:bg-tint hover:text-ink">
                    <Copy size={13} aria-hidden />
                  </button>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section>
        <h3 className="flex items-center gap-2 text-[15px]">
          <Link2 size={15} aria-hidden /> {t("admin.teams.project")}
        </h3>
        {sub.loading && !sub.data ? (
          <p className="mt-2 text-[13px] text-mist">…</p>
        ) : sub.data && sub.data.links.length > 0 ? (
          <ul className="mt-2 grid gap-1.5">
            {sub.data.links.map((l, i) => (
              <li key={i}>
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 break-all text-[14px] text-sky hover:underline">
                  {l.label ? `${l.label}: ` : ""}
                  {l.url} <ExternalLink size={13} aria-hidden />
                </a>
              </li>
            ))}
            {sub.data.note && <li className="whitespace-pre-line text-[14px]">{sub.data.note}</li>}
          </ul>
        ) : (
          <p className="mt-2 text-[13px] text-mist">{t("admin.judge.noLinks")}</p>
        )}
      </section>

      {confirmLink && (
        <section>
          <h3 className="text-[15px]">{t("admin.teams.confirmLink")}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="min-w-0 break-all rounded-md bg-tint px-2 py-1 text-[12px]">{confirmLink}</code>
            <button type="button" onClick={() => copy(confirmLink)} className={smallBtn}>
              <Copy size={14} aria-hidden /> {t("admin.teams.copy")}
            </button>
          </div>
        </section>
      )}

      <div>
        <button type="button" onClick={onClose} className={btn.ghost}>
          {t("admin.teams.close")}
        </button>
      </div>
    </div>
  );
}

function Remove({ team, onClose }: { team: TeamWithLead; onClose: () => void }) {
  const toast = useToast();
  // the standard text, shown ready to edit; left as it is, the bot sends it in each person's own language
  const standard = t("admin.teams.removeMsg", { team: team.teamName });
  const [msg, setMsg] = useState(standard);
  const custom = msg.trim() && msg.trim() !== standard.trim() ? msg.trim() : null;
  const remove = useAction(async (notify: boolean) => staff.removeTeam(team.id, notify, notify ? custom : null));
  const reachable = team.people.length;

  async function go(notify: boolean) {
    const sent = await remove.run(notify);
    if (sent === undefined) return;
    toast(notify ? t("admin.teams.removedSent", { team: team.teamName, n: sent }) : t("admin.teams.removedQuiet", { team: team.teamName }));
    onClose();
  }

  return (
    <div className="grid gap-4">
      <h2 className="text-[22px]">{t("admin.teams.removeTitle", { team: team.teamName })}</h2>
      <p className="text-[14px] text-mist">{t("admin.teams.removeText", { n: reachable })}</p>
      <label className="grid gap-1.5">
        <span className="text-[13px] font-semibold">{t("admin.teams.removeMsgTitle")}</span>
        <Textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={5} maxLength={3500} />
        <span className="flex flex-wrap items-center gap-x-3 text-[12px] text-mist">
          {custom ? t("admin.teams.removeMsgCustom") : t("admin.teams.removeMsgStandard")}
          {custom && (
            <button type="button" onClick={() => setMsg(standard)} className="min-h-9 font-semibold text-sky hover:underline">
              {t("admin.teams.removeMsgReset")}
            </button>
          )}
        </span>
      </label>
      <ErrorNote>{remove.error}</ErrorNote>
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <button type="button" disabled={remove.pending} onClick={() => go(true)} className={`${btn.sm} min-h-11 bg-bad px-4 text-white hover:opacity-90 disabled:opacity-60`}>
          {remove.pending ? <Spinner /> : <Send size={14} aria-hidden />} {t("admin.teams.removeNotify")}
        </button>
        <button type="button" disabled={remove.pending} onClick={() => go(false)} className={`${smallBtn} text-bad-ink disabled:opacity-60`}>
          <Trash2 size={14} aria-hidden /> {t("admin.teams.removeQuiet")}
        </button>
        <button type="button" disabled={remove.pending} onClick={onClose} className={smallBtn}>
          {t("admin.teams.cancel")}
        </button>
      </div>
    </div>
  );
}
