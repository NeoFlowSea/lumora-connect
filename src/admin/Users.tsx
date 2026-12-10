import { useEffect, useMemo, useState } from "react";
import { Award, BadgeCheck, Copy, ExternalLink, Search, Send, ShieldCheck, Trash2, Users as UsersIcon } from "lucide-react";
import { api } from "../api";
import { staff, type Person } from "../api/staff";
import { useAction, useApi, useSession } from "../api/hooks";
import type { AdminLevel, AdminProfile } from "../api/types";
import { Card, Empty, ErrorNote, Field, Input, Select, Skeleton, Spinner } from "../components/form";
import { Modal, Pill, btn, useToast } from "../components/ui";
import { cityLabel, fmtDate, locale, t } from "../i18n";
import { Avatar } from "../app/parts/common";
import { AdminHeader, FilterChip } from "./AdminShell";
import { ordinal } from "./events/shared";

/* #/admin/users: everyone with an account. A row shows the name, the Telegram @username, how the
   person signs in (Google or Telegram), the role and the team. "Details" opens everything else:
   contacts, account dates, every team with its status and the QR pass, and the actions:
   change the role (participant, volunteer, judge, moderator, super admin; super admins only),
   verify or unverify, give a badge, delete the account (super admins only).
   Data: adm_people() and adm_demote() (supabase/migrations/0012). */

type Role = "participant" | AdminLevel;
const ROLES: Role[] = ["participant", "volunteer", "judge", "moderator", "super"];
const roleOf = (p: Person): Role | "company" => (p.kind === "admin" ? (p.level ?? "moderator") : p.kind === "company" ? "company" : "participant");
const roleLabel = (r: Role | "company") => (r === "participant" ? t("admin.people.participant") : r === "company" ? t("admin.kind.company") : t(`admin.level.${r}`));
const day = (iso: string | null) => (iso ? fmtDate(new Date(iso), { day: "numeric", month: "short", year: "numeric" }) : "—");
const dayTime = (iso: string | null) => (iso ? fmtDate(new Date(iso), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");

type Tab = "all" | "participants" | "staff" | "teams";

export function Users() {
  const me = useSession() as AdminProfile | null;
  const isSuper = me?.level === "super";
  const people = useApi(() => staff.people(), []);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [open, setOpen] = useState<string | null>(null);

  const all = people.data ?? [];
  const counts = {
    all: all.length,
    participants: all.filter((p) => p.kind === "talent").length,
    staff: all.filter((p) => p.kind === "admin").length,
    teams: all.filter((p) => p.teams.length > 0).length,
  };
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^@/, "");
    return all.filter((p) => {
      if (tab === "participants" && p.kind !== "talent") return false;
      if (tab === "staff" && p.kind !== "admin") return false;
      if (tab === "teams" && !p.teams.length) return false;
      if (!s) return true;
      return [p.name, p.tg ?? "", p.email ?? "", ...p.teams.map((x) => x.team)].join(" ").toLowerCase().includes(s);
    });
  }, [all, q, tab]);
  const current = all.find((p) => p.id === open) ?? null;

  return (
    <div>
      <AdminHeader title={t("admin.users.title")} text={t("admin.people.lead")} />

      {!isSuper && (
        <div className="mb-5 flex items-start gap-2 rounded-lg border border-line bg-tint px-4 py-3 text-[13px] text-sky">
          <ShieldCheck size={16} className="mt-0.5 shrink-0" />
          {t("admin.people.moderatorNote")}
        </div>
      )}

      <div className="mb-4 grid gap-3">
        <label className="relative max-w-[520px]">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("admin.people.search")} className="pl-9" aria-label={t("admin.people.search")} />
        </label>
        <div className="flex flex-wrap gap-2">
          {(["all", "participants", "staff", "teams"] as Tab[]).map((k) => (
            <FilterChip key={k} on={tab === k} onClick={() => setTab(k)}>
              {t(`admin.people.tab.${k}`)} <span className="text-mist">{counts[k].toLocaleString(locale())}</span>
            </FilterChip>
          ))}
        </div>
      </div>

      <ErrorNote>{people.error}</ErrorNote>
      {people.loading && !people.data ? (
        <Skeleton rows={5} className="h-16" />
      ) : !rows.length ? (
        <Empty icon={<UsersIcon size={20} />} title={t("admin.users.noneTitle")} text={t("admin.people.none")} />
      ) : (
        <Card className="p-0 md:p-0">
          {/* column titles on wide screens */}
          <div className="hidden grid-cols-[minmax(0,1.6fr)_120px_130px_minmax(0,1.3fr)_auto] gap-4 border-b border-line px-5 py-2.5 text-[12px] font-medium text-mist lg:grid">
            <span>{t("admin.people.col.person")}</span>
            <span>{t("admin.people.col.via")}</span>
            <span>{t("admin.people.col.role")}</span>
            <span>{t("admin.people.col.team")}</span>
            <span className="w-[92px]" />
          </div>
          <ul className="divide-y divide-line">
            {rows.map((p) => (
              <PersonRow key={p.id} p={p} isMe={p.id === me?.id} onOpen={() => setOpen(p.id)} />
            ))}
          </ul>
        </Card>
      )}

      <Modal open={!!current} onClose={() => setOpen(null)} wide>
        {current && <PersonDetails p={current} isSuper={isSuper} isMe={current.id === me?.id} onClose={() => setOpen(null)} onChanged={people.reload} />}
      </Modal>
    </div>
  );
}

/** Telegram or Google, with its mark */
function Via({ via }: { via: Person["via"] }) {
  if (via === "telegram")
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px]">
        <span className="grid h-5 w-5 place-items-center rounded-full bg-[#2aabee] text-white" aria-hidden>
          <Send size={11} />
        </span>
        Telegram
      </span>
    );
  if (via === "google")
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px]">
        <span className="grid h-5 w-5 place-items-center rounded-full border border-line bg-white text-[11px] font-bold text-[#4285f4]" aria-hidden>
          G
        </span>
        Google
      </span>
    );
  return <span className="text-[13px] text-mist">{t("admin.people.viaEmail")}</span>;
}

function RolePill({ p }: { p: Person }) {
  const r = roleOf(p);
  return <Pill tone={r === "participant" ? "line" : r === "company" ? "tint" : "blue"}>{roleLabel(r)}</Pill>;
}

function PersonRow({ p, isMe, onOpen }: { p: Person; isMe: boolean; onOpen: () => void }) {
  const first = p.teams[0];
  return (
    <li className="grid gap-3 px-3 py-3 md:px-5 lg:grid-cols-[minmax(0,1.6fr)_120px_130px_minmax(0,1.3fr)_auto] lg:items-center lg:gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={p.name || "?"} size={40} tone={p.kind === "admin" ? "accent" : "blue"} />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[15px] font-semibold">{p.name || "—"}</span>
            {p.verified && <BadgeCheck size={14} className="shrink-0 text-sky" aria-label={t("common.status.verified")} />}
            {isMe && <span className="shrink-0 text-[12px] text-mist">{t("admin.users.you")}</span>}
          </div>
          <div className="truncate text-[13px] text-mist">{p.tg ? `@${p.tg}` : p.email ?? (p.via === "telegram" ? t("admin.people.tgNoUsername") : t("admin.people.noTg"))}</div>
          <Warnings p={p} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 lg:contents">
        <span className="lg:block">
          <Via via={p.via} />
        </span>
        <span className="lg:block">
          <RolePill p={p} />
        </span>
        <span className="min-w-0 text-[13px] lg:block">
          {first ? (
            <span className="block truncate">
              <span className="font-semibold">{first.team}</span>
              <span className="text-mist">
                {" "}
                · {cityLabel(first.city)}
                {p.teams.length > 1 ? ` +${p.teams.length - 1}` : ""}
              </span>
            </span>
          ) : (
            <span className="text-mist">{t("admin.people.noTeam")}</span>
          )}
        </span>
      </div>
      <button type="button" onClick={onOpen} className={`${btn.sm} min-h-11 w-full border border-line hover:border-sky hover:bg-tint sm:w-auto md:min-h-9`}>
        {t("admin.people.details")}
      </button>
    </li>
  );
}

function PersonDetails({ p, isSuper, isMe, onClose, onChanged }: { p: Person; isSuper: boolean; isMe: boolean; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [role, setRole] = useState<Role>(roleOf(p) === "company" ? "participant" : (roleOf(p) as Role));
  const [awarding, setAwarding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [writing, setWriting] = useState(false);
  useEffect(() => setRole(roleOf(p) === "company" ? "participant" : (roleOf(p) as Role)), [p]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(t("admin.teams.copied", { text }));
    } catch {
      /* clipboard blocked */
    }
  };

  const changeRole = useAction(async (to: Role) => {
    if (to === "participant") await staff.demote(p.id);
    else if (p.kind === "admin") await api.admin.setAdminLevel(p.id, to);
    else await staff.promote(p.id, to);
    onChanged();
    return true;
  });
  const verify = useAction(async (v: boolean) => {
    await api.admin.setVerified(p.id, v);
    onChanged();
    return true;
  });

  const current = roleOf(p);
  // nobody can sign in to an old-sign-in account, so a role there would do nothing
  const canRole = isSuper && !isMe && p.kind !== "company" && !p.oldSignIn;

  return (
    <div className="grid gap-6">
      <div className="flex min-w-0 items-center gap-4">
        <Avatar name={p.name || "?"} size={56} tone={p.kind === "admin" ? "accent" : "blue"} />
        <div className="min-w-0">
          <h2 className="break-words text-[22px]">{p.name || "—"}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <RolePill p={p} />
            {p.kind === "talent" && (p.verified ? <Pill tone="good"><BadgeCheck size={12} /> {t("common.status.verified")}</Pill> : <Pill tone="line">{t("common.status.unverified")}</Pill>)}
            <Via via={p.via} />
          </div>
        </div>
      </div>

      {(p.oldSignIn || (p.sameTg?.length ?? 0) > 0) && (
        <div className="grid gap-1.5 rounded-lg border border-line bg-tint px-4 py-3 text-[13px]">
          {p.oldSignIn && <p>{t("admin.people.oldSignInText")}</p>}
          {(p.sameTg?.length ?? 0) > 0 && <p>{t("admin.people.sameTgText", { tg: p.tg ?? "", names: (p.sameTg ?? []).join(", ") })}</p>}
        </div>
      )}

      <section className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        <Info label="Telegram">
          {p.tg ? (
            <span className="flex flex-wrap items-center gap-1">
              <button type="button" onClick={() => copy(`@${p.tg}`)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg font-mono text-[14px] hover:text-sky">
                @{p.tg} <Copy size={13} className="text-mist" aria-hidden />
              </button>
              <a href={`https://t.me/${p.tg}`} target="_blank" rel="noopener noreferrer" aria-label={t("admin.teams.openTg", { u: p.tg })} className="grid h-9 w-9 place-items-center rounded-lg text-sky hover:bg-tint">
                <ExternalLink size={14} aria-hidden />
              </a>
            </span>
          ) : (
            <span className="text-mist">{p.tgLinked || p.via === "telegram" ? t("admin.people.tgNoUsername") : t("admin.people.noTg")}</span>
          )}
        </Info>
        <Info label={t("admin.people.email")}>
          {p.email ? (
            <button type="button" onClick={() => copy(p.email!)} className="inline-flex min-h-9 items-center gap-1.5 break-all text-left text-[14px] hover:text-sky">
              {p.email} <Copy size={13} className="shrink-0 text-mist" aria-hidden />
            </button>
          ) : (
            <span className="text-mist">{t("admin.people.noEmail")}</span>
          )}
        </Info>
        <Info label={t("admin.people.joined")}>{day(p.createdAt)}</Info>
        <Info label={t("admin.people.lastSignIn")}>{dayTime(p.lastSignIn)}</Info>
        <Info label={t("admin.people.channel")}>{p.channelOkAt ? t("admin.people.channelOk", { when: day(p.channelOkAt) }) : <span className="text-mist">{t("admin.people.channelNo")}</span>}</Info>
        {p.city && <Info label={t("admin.people.city")}>{p.city}</Info>}
        {p.badges > 0 && <Info label={t("admin.users.badges")}>{p.badges}</Info>}
      </section>

      <section>
        <h3 className="text-[15px]">{t("admin.people.teams", { n: p.teams.length })}</h3>
        {p.teams.length === 0 ? (
          <p className="mt-2 text-[14px] text-mist">{t("admin.people.noTeam")}</p>
        ) : (
          <ul className="mt-2 grid gap-2">
            {p.teams.map((x) => (
              <li key={x.teamId} className="rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="break-words text-[15px] font-semibold">
                      {x.team} <span className="text-[12px] font-normal text-sky">{x.lead ? t("admin.teams.lead") : t("admin.people.member")}</span>
                    </div>
                    <div className="text-[13px] text-mist">
                      {x.event} · {cityLabel(x.city)} · {day(x.start ? `${x.start.slice(0, 10)}T12:00` : null)}
                    </div>
                  </div>
                  <a href={`#/admin/events/${x.eventId}/teams`} onClick={onClose} className="inline-flex min-h-9 items-center gap-1 text-[13px] font-semibold text-sky hover:underline">
                    {t("admin.people.openEvent")} <ExternalLink size={12} aria-hidden />
                  </a>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Pill tone={x.confirmed ? "good" : "line"}>{x.confirmed ? t("admin.teams.memberConfirmed") : t("admin.teams.memberNotConfirmed")}</Pill>
                  {x.teamConfirmed && <Pill tone="good">{t("admin.teams.stConfirmed")}</Pill>}
                  <Pill tone={x.pass ? "good" : "line"}>{x.pass ? t("admin.people.pass") : t("admin.people.noPass")}</Pill>
                  {x.arrived && <Pill tone="blue">{t("admin.people.arrived")}</Pill>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!isMe && (
        <section className="grid gap-4 border-t border-line pt-5">
          <h3 className="text-[15px]">{t("admin.people.actions")}</h3>
          {canRole && (
            <div className="grid gap-2">
              <span className="text-[13px] text-mist">{t("admin.people.roleLabel")}</span>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("admin.people.roleLabel")}>
                  {ROLES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      role="radio"
                      aria-checked={role === r}
                      onClick={() => setRole(r)}
                      className={`min-h-11 rounded-lg border px-3 text-[13px] font-semibold transition-colors md:min-h-9 ${role === r ? "border-accent bg-accent text-on-accent" : "border-line hover:border-sky"}`}
                    >
                      {roleLabel(r)}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={changeRole.pending || role === current}
                  onClick={async () => {
                    if (!window.confirm(t("admin.people.roleAsk", { name: p.name, role: roleLabel(role) }))) return;
                    if (await changeRole.run(role)) toast(t("admin.people.roleDone", { name: p.name, role: roleLabel(role) }));
                  }}
                  className={`${btn.sm} min-h-11 bg-blue text-white hover:bg-blue-deep disabled:opacity-50 md:min-h-9`}
                >
                  {changeRole.pending && <Spinner />} {t("admin.people.roleApply")}
                </button>
              </div>
              <p className="text-[12px] text-mist">{t(`admin.people.roleHint.${role}`)}</p>
              <ErrorNote>{changeRole.error}</ErrorNote>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {p.kind === "talent" && (
              <button
                type="button"
                disabled={verify.pending}
                onClick={async () => {
                  if (await verify.run(!p.verified)) toast(t(p.verified ? "admin.users.unverifiedToast" : "admin.users.verifiedToast", { name: p.name }));
                }}
                className={`${btn.sm} min-h-11 border border-line hover:border-sky hover:bg-tint disabled:opacity-60 md:min-h-9`}
              >
                {verify.pending ? <Spinner /> : <BadgeCheck size={15} />} {t(p.verified ? "admin.users.unverify" : "admin.users.verify")}
              </button>
            )}
            {p.kind === "talent" && (
              <button type="button" onClick={() => setAwarding(true)} className={`${btn.sm} min-h-11 border border-line hover:border-sky hover:bg-tint md:min-h-9`}>
                <Award size={15} /> {t("admin.users.award")}
              </button>
            )}
            {isSuper && (
              <button
                type="button"
                onClick={() => setWriting(true)}
                disabled={!p.tgLinked && !p.tg}
                title={!p.tgLinked && !p.tg ? t("admin.people.noTgToWrite") : undefined}
                className={`${btn.sm} min-h-11 border border-line hover:border-sky hover:bg-tint disabled:opacity-50 md:min-h-9`}
              >
                <Send size={15} /> {t("admin.people.write")}
              </button>
            )}
            {isSuper && (
              <button type="button" onClick={() => setDeleting(true)} className={`${btn.sm} min-h-11 border border-line text-bad-ink hover:border-bad hover:bg-bad/10 md:min-h-9`}>
                <Trash2 size={15} /> {t("admin.users.delete")}
              </button>
            )}
          </div>
          <ErrorNote>{verify.error}</ErrorNote>
        </section>
      )}

      <div>
        <button type="button" onClick={onClose} className={btn.ghost}>
          {t("admin.teams.close")}
        </button>
      </div>

      <AwardModal talent={awarding ? { id: p.id, name: p.name } : null} onClose={() => setAwarding(false)} />
      <Modal open={writing} onClose={() => setWriting(false)}>
        {writing && <WriteModal p={p} onClose={() => setWriting(false)} />}
      </Modal>
      <DeleteModal
        user={deleting ? { id: p.id, name: p.name } : null}
        onClose={() => {
          setDeleting(false);
          onChanged();
        }}
        onDeleted={onClose}
      />
    </div>
  );
}

/** a message to one person through the Lumora bot */
function WriteModal({ p, onClose }: { p: Person; onClose: () => void }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const send = useAction(async () => {
    await staff.message(p.id, text);
    return true;
  });
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await send.run()) {
          toast(t("admin.people.sent", { name: p.name }));
          onClose();
        }
      }}
    >
      <h2 className="break-words text-[22px]">{t("admin.people.writeTitle", { name: p.name })}</h2>
      <p className="text-[14px] text-mist">{t("admin.people.writeLead", { who: p.tg ? `@${p.tg}` : p.name })}</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        maxLength={3500}
        autoFocus
        placeholder={t("admin.people.writeHint")}
        aria-label={t("admin.people.writeTitle", { name: p.name })}
        className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] outline-none focus:border-sky"
      />
      <ErrorNote>{send.error}</ErrorNote>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={send.pending || !text.trim()} className={`${btn.primary} disabled:opacity-50`}>
          {send.pending ? <Spinner /> : <Send size={16} />} {t("admin.people.send")}
        </button>
        <button type="button" onClick={onClose} className={btn.ghost}>
          {t("common.action.cancel")}
        </button>
      </div>
    </form>
  );
}

/** small flags under the name: the account can't be used, or another account has the same Telegram */
function Warnings({ p }: { p: Person }) {
  if (!p.oldSignIn && !(p.sameTg?.length ?? 0)) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {p.oldSignIn && <Pill tone="line">{t("admin.people.oldSignIn")}</Pill>}
      {(p.sameTg?.length ?? 0) > 0 && <Pill tone="tint">{t("admin.people.sameTg", { names: (p.sameTg ?? []).join(", ") })}</Pill>}
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px] text-mist">{label}</div>
      <div className="mt-0.5 text-[14px]">{children}</div>
    </div>
  );
}

function AwardModal({ talent, onClose }: { talent: { id: string; name: string } | null; onClose: () => void }) {
  const toast = useToast();
  const events = useApi(() => api.hackathons.list({ includeDrafts: true }), []);
  const [eventId, setEventId] = useState("");
  const [place, setPlace] = useState("1");
  const [title, setTitle] = useState("1st place");
  const [titleTouched, setTitleTouched] = useState(false);
  const [team, setTeam] = useState("");
  const award = useAction(async () => {
    await api.admin.awardBadge(talent!.id, {
      hackathonId: eventId,
      place: place ? Number(place) : null,
      title,
      teamName: team.trim() || undefined,
    });
    return true as const;
  });

  /* real rounds keep their real podium team names, so sample people never get a badge from them */
  const options = (events.data ?? []).filter((h) => h.demo || h.status !== "finished" || !h.podium.length);
  const event = options.find((e) => e.id === eventId);
  const placeOptions = useMemo(() => {
    const n = Math.max(event?.places.length ?? 3, 3);
    return [{ value: "", label: t("admin.award.noPlace") }, ...Array.from({ length: n }, (_, i) => ({ value: String(i + 1), label: t("app.hack.placeN", { n: i + 1 }) }))];
  }, [event]);

  useEffect(() => {
    if (talent) {
      setEventId("");
      setPlace("1");
      setTitle("1st place");
      setTitleTouched(false);
      setTeam("");
      award.setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talent]);

  useEffect(() => {
    if (!eventId && options.length) setEventId(options[0].id);
  }, [options, eventId]);

  // prefill the title from the event's own place titles until the admin edits it. Stored in English so every language can translate it.
  useEffect(() => {
    if (titleTouched) return;
    if (!place) {
      setTitle("Finalist");
      return;
    }
    const n = Number(place);
    setTitle(event?.places.find((p) => p.place === n)?.title ?? `${ordinal(n)} place`);
  }, [place, event, titleTouched]);

  return (
    <Modal open={!!talent} onClose={onClose}>
      {talent && (
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await award.run()) {
              toast(t("admin.award.toast", { name: talent.name }));
              onClose();
            }
          }}
        >
          <h2 className="text-[22px]">{t("admin.award.title")}</h2>
          <p className="text-[14px] text-mist">{t("admin.award.text", { name: talent.name })}</p>
          <Field label={t("admin.award.event")} hint={t("admin.award.eventHint")}>
            {events.loading ? (
              <Skeleton rows={1} className="h-11" />
            ) : (
              <Select
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                options={options.map((h) => ({ value: h.id, label: `${h.title}${h.status === "draft" ? ` (${t("admin.award.draft")})` : ""}` }))}
              />
            )}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("admin.award.place")}>
              <Select value={place} onChange={(e) => setPlace(e.target.value)} options={placeOptions} />
            </Field>
            <Field label={t("admin.award.badgeTitle")} hint={t("admin.award.badgeTitleHint")}>
              <Input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setTitleTouched(true);
                }}
              />
            </Field>
          </div>
          <Field label={t("admin.award.team")} hint={t("admin.optional")}>
            <Input value={team} onChange={(e) => setTeam(e.target.value)} placeholder="Night Owls" />
          </Field>
          <ErrorNote>{award.error}</ErrorNote>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={award.pending || !eventId} className={`${btn.primary} disabled:opacity-60`}>
              {award.pending ? <Spinner /> : <Award size={16} />} {t("admin.users.award")}
            </button>
            <button type="button" onClick={onClose} className={btn.ghost}>
              {t("common.action.cancel")}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function DeleteModal({ user, onClose, onDeleted }: { user: { id: string; name: string } | null; onClose: () => void; onDeleted?: () => void }) {
  const toast = useToast();
  const del = useAction(async (id: string) => {
    await api.admin.deleteUser(id);
    return true as const;
  });
  return (
    <Modal open={!!user} onClose={onClose}>
      {user && (
        <div className="grid gap-4">
          <h2 className="break-words text-[22px]">{t("admin.users.deleteTitle", { name: user.name })}</h2>
          <p className="text-[14px] leading-relaxed text-mist">{t("admin.users.deleteText")}</p>
          <ErrorNote>{del.error}</ErrorNote>
          <div className="flex flex-wrap gap-3">
            <button
              disabled={del.pending}
              onClick={async () => {
                if (await del.run(user.id)) {
                  toast(t("admin.users.deletedToast", { name: user.name }));
                  onClose();
                  onDeleted?.();
                }
              }}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-bad px-5 text-[15px] font-semibold text-white hover:bg-bad/90 disabled:opacity-60"
            >
              {del.pending ? <Spinner /> : <Trash2 size={15} />} {t("admin.users.delete")}
            </button>
            <button onClick={onClose} className={btn.ghost}>
              {t("common.action.cancel")}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
