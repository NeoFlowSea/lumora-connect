import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Activity, Check, RefreshCw, Send, TriangleAlert } from "lucide-react";
import { staff, type BotHealth, type BotPerson, type BotStats, type SystemStatus as Status } from "../api/staff";
import { Modal, btn } from "../components/ui";
import { useApi } from "../api/hooks";
import { Card, Skeleton } from "../components/form";
import { Pill } from "../components/ui";
import { fmtDate, t } from "../i18n";

/* Admin overview: is everything running? The database (adm_status), the bot (its public health
   check, which also sends anything left in its queue) and the numbers behind them.
   "Check again" says what it is doing: checking (a turning icon), updated, or the check failed. */

const when = (iso: string | null) => (iso ? fmtDate(new Date(iso), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const clock = (d: Date) => fmtDate(d, { hour: "2-digit", minute: "2-digit" });

type Phase = "checking" | "updated" | "failed" | "idle";

const LANG_NAME: Record<string, string> = { ru: "Русский", uz: "O'zbekcha", en: "English" };

/** the people who use the bot, their Telegram languages, and the channels and groups it is in */
export function BotUsage() {
  const stats = useApi(() => staff.botStats(), []);
  const [open, setOpen] = useState(false);
  const s = stats.data as BotStats | undefined;
  if (!s) return stats.error ? <Card className="mt-6"><p className="text-[13px] text-mist">{stats.error}</p></Card> : null;
  const langs = Object.entries(s.langs).sort((a, b) => b[1] - a[1]);
  const cells = [
    { k: "admin.bot.people", v: s.people },
    { k: "admin.bot.week", v: s.week },
    { k: "admin.bot.today", v: s.today },
    { k: "admin.bot.linked", v: s.linked },
    { k: "admin.bot.blocked", v: s.blocked ?? 0 },
  ];
  return (
    <Card className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[17px]">
          <Send size={17} /> {t("admin.bot.title")}
        </h2>
        <button type="button" onClick={() => setOpen(true)} className={`${btn.sm} min-h-11 border border-line hover:border-sky hover:bg-tint md:min-h-9`}>
          {t("admin.bot.details")}
        </button>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {cells.map((c) => (
          <div key={c.k} className="rounded-lg bg-tint px-3 py-3">
            <dt className="text-[12px] text-mist">{t(c.k)}</dt>
            <dd className="mt-1 text-[24px] font-bold leading-none tabular-nums">{c.v}</dd>
          </div>
        ))}
      </dl>
      {langs.length > 0 && (
        <p className="mt-3 text-[13px] text-mist">
          {t("admin.bot.langs")}: {langs.map(([l, n]) => `${LANG_NAME[l] ?? l} ${n}`).join(" · ")}
        </p>
      )}
      <h3 className="mt-5 text-[14px]">{t("admin.bot.chats")}</h3>
      {s.chats.length === 0 ? (
        <p className="mt-1 text-[13px] text-mist">{t("admin.bot.noChats")}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {s.chats.map((c, i) => (
            <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[14px]">
              <span className="min-w-0 break-words">
                {c.title || "—"} {c.username && <span className="text-mist">@{c.username}</span>}
                <span className="block text-[12px] text-mist">{t(`admin.bot.type.${c.type}`)} · {when(c.at)}</span>
              </span>
              <Pill tone={c.status === "administrator" || c.status === "member" ? "good" : "line"}>{t(`admin.bot.st.${c.status}`)}</Pill>
            </li>
          ))}
        </ul>
      )}
      <Modal open={open} onClose={() => setOpen(false)} wide>
        {open && <BotPeople onClose={() => setOpen(false)} />}
      </Modal>
    </Card>
  );
}

type PeopleFilter = "all" | "active" | "blocked" | "noAccount";

/** everyone the bot knows: name, @username, language, first and last time, account, teams, blocked */
function BotPeople({ onClose }: { onClose: () => void }) {
  const people = useApi(() => staff.botPeople(), []);
  const [f, setF] = useState<PeopleFilter>("all");
  const list = (people.data ?? []).filter((p: BotPerson) =>
    f === "blocked" ? !!p.blockedAt : f === "active" ? !p.blockedAt && Date.now() - new Date(p.lastAt).getTime() < 7 * 864e5 : f === "noAccount" ? !p.account : true,
  );
  return (
    <div className="grid gap-4">
      <h2 className="text-[22px]">{t("admin.bot.peopleTitle")}</h2>
      <p className="text-[13px] text-mist">{t("admin.bot.peopleLead")}</p>
      <div className="flex flex-wrap gap-2">
        {(["all", "active", "blocked", "noAccount"] as PeopleFilter[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setF(k)}
            aria-pressed={f === k}
            className={`min-h-11 rounded-lg border px-3 text-[13px] font-semibold md:min-h-9 ${f === k ? "border-sky bg-tint" : "border-line hover:border-sky"}`}
          >
            {t(`admin.bot.f.${k}`)}
          </button>
        ))}
      </div>
      {people.loading && !people.data ? (
        <Skeleton rows={4} className="h-10" />
      ) : !list.length ? (
        <p className="text-[14px] text-mist">{t("admin.bot.none")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[12px] text-mist">
                <th className="py-2 pr-3 font-medium">{t("admin.bot.col.person")}</th>
                <th className="py-2 pr-3 font-medium">{t("admin.bot.col.lang")}</th>
                <th className="py-2 pr-3 font-medium">{t("admin.bot.col.first")}</th>
                <th className="py-2 pr-3 font-medium">{t("admin.bot.col.last")}</th>
                <th className="py-2 pr-3 font-medium">{t("admin.bot.col.account")}</th>
                <th className="py-2 font-medium">{t("admin.bot.col.status")}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p, i) => (
                <tr key={i} className="border-b border-line align-top">
                  <td className="py-2 pr-3">
                    <div className="font-semibold">{p.name || "—"}</div>
                    {p.username ? (
                      <a href={`https://t.me/${p.username}`} target="_blank" rel="noopener noreferrer" className="text-sky hover:underline">
                        @{p.username}
                      </a>
                    ) : (
                      <span className="text-mist">{t("admin.people.tgNoUsername")}</span>
                    )}
                  </td>
                  <td className="py-2 pr-3">{LANG_NAME[(p.lang ?? "").split("-")[0]] ?? p.lang ?? "—"}</td>
                  <td className="py-2 pr-3 tabular-nums">{when(p.firstAt)}</td>
                  <td className="py-2 pr-3 tabular-nums">{when(p.lastAt)}</td>
                  <td className="py-2 pr-3">
                    {p.account ?? <span className="text-mist">{t("admin.bot.noAccount")}</span>}
                    {p.teams > 0 && <div className="text-[12px] text-mist">{t("admin.bot.teamsN", { n: p.teams })}</div>}
                  </td>
                  <td className="py-2">
                    {p.blockedAt ? <Pill tone="line">{t("admin.bot.isBlocked", { when: when(p.blockedAt) })}</Pill> : <Pill tone="good">{t("admin.bot.isActive")}</Pill>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div>
        <button type="button" onClick={onClose} className={btn.ghost}>
          {t("admin.teams.close")}
        </button>
      </div>
    </div>
  );
}

export function SystemStatus() {
  const [s, setS] = useState<Status | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [b, setB] = useState<BotHealth | null>(null);
  const [phase, setPhase] = useState<Phase>("checking");
  const [at, setAt] = useState<Date | null>(null);

  const check = useCallback(async (manual: boolean) => {
    setPhase("checking");
    const [db, bot] = await Promise.allSettled([staff.status(), staff.botHealth()]);
    if (db.status === "fulfilled") {
      setS(db.value);
      setDbError(null);
    } else {
      setDbError(db.reason instanceof Error ? db.reason.message : String(db.reason));
    }
    const health = bot.status === "fulfilled" ? bot.value : null;
    setB(health);
    setAt(new Date());
    const failed = db.status === "rejected" || !health;
    setPhase(failed ? "failed" : manual ? "updated" : "idle");
  }, []);

  useEffect(() => {
    void check(false);
  }, [check]);

  const hook = b && typeof b.webhook === "object" ? b.webhook : null;
  const botOk = !!b && !!hook?.set && !hook.lastError;
  const channelOk = b?.channel === "administrator" || b?.channel === "creator";
  const first = phase === "checking" && !s && !b && !dbError;

  const row = (label: string, ok: boolean | null, value: string) => (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2">
      <span className="text-[14px]">{label}</span>
      <span className="flex min-w-0 items-center gap-2 text-[13px] text-mist">
        <span className="min-w-0 break-words">{value}</span>
        {ok !== null && <Pill tone={ok ? "good" : "line"}>{ok ? t("admin.status.ok") : t("admin.status.problem")}</Pill>}
      </span>
    </div>
  );

  return (
    <Card className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[17px]">
          <Activity size={17} /> {t("admin.status.title")}
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          {/* what the last check did; the turning icon runs on JS so it turns even with reduced motion */}
          <span className="inline-flex items-center gap-1.5 text-[13px]" role="status" aria-live="polite">
            {phase === "checking" && <span className="text-mist">{t("admin.status.checking")}</span>}
            {phase === "updated" && at && (
              <span className="inline-flex items-center gap-1 font-semibold text-good">
                <Check size={14} aria-hidden /> {t("admin.status.updated", { time: clock(at) })}
              </span>
            )}
            {phase === "failed" && (
              <span className="inline-flex items-center gap-1 font-semibold text-bad-ink">
                <TriangleAlert size={14} aria-hidden /> {t("admin.status.failed")}
              </span>
            )}
          </span>
          <button
            type="button"
            disabled={phase === "checking"}
            onClick={() => void check(true)}
            className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-sky hover:underline disabled:cursor-wait disabled:opacity-70 md:min-h-8"
          >
            <motion.span
              className="inline-grid"
              animate={phase === "checking" ? { rotate: 360 } : { rotate: 0 }}
              transition={phase === "checking" ? { repeat: Infinity, duration: 0.9, ease: "linear" } : { duration: 0 }}
            >
              <RefreshCw size={14} aria-hidden />
            </motion.span>
            {t("admin.status.refresh")}
          </button>
        </div>
      </div>
      {first ? (
        <div className="mt-4">
          <Skeleton rows={3} className="h-8" />
        </div>
      ) : (
        <div className={`mt-2 divide-y divide-line transition-opacity ${phase === "checking" ? "opacity-60" : ""}`}>
          {row(t("admin.status.db"), !dbError, dbError ? dbError : t("admin.status.checked", { time: when(s?.checkedAt ?? null) }))}
          {row(t("admin.status.bot"), botOk, b ? `${b.bot}${hook?.lastError ? ` · ${hook.lastError}` : ""}` : t("admin.status.noAnswer"))}
          {row(t("admin.status.channel"), b ? channelOk : false, b ? b.channel : "—")}
          {row(
            t("admin.status.queue"),
            s ? s.outboxFailed === 0 : null,
            s ? t("admin.status.queueValue", { waiting: s.outboxWaiting, failed: s.outboxFailed, last: when(s.lastSent) }) : "—",
          )}
          {s && row(t("admin.status.numbers"), null, t("admin.status.numbersValue", { users: s.users, tg: s.telegram, teams: s.teams, passes: s.passes }))}
        </div>
      )}
    </Card>
  );
}
