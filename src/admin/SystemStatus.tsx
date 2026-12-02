import { Activity, RefreshCw } from "lucide-react";
import { staff } from "../api/staff";
import { useApi } from "../api/hooks";
import { Card, Skeleton } from "../components/form";
import { Pill } from "../components/ui";
import { locale, t } from "../i18n";

/* Admin overview: is everything running? The database (adm_status), the bot (its public health
   check, which also sends anything left in its queue) and the numbers behind them. */

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");

export function SystemStatus() {
  const db = useApi(() => staff.status(), []);
  const bot = useApi(() => staff.botHealth(), []);
  const s = db.data;
  const b = bot.data;
  const hook = b && typeof b.webhook === "object" ? b.webhook : null;
  const botOk = !!b && !!hook?.set && !hook.lastError;
  const channelOk = b?.channel === "administrator" || b?.channel === "creator";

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
        <button
          type="button"
          onClick={() => {
            db.reload();
            bot.reload();
          }}
          className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-sky hover:underline md:min-h-8"
        >
          <RefreshCw size={14} /> {t("admin.status.refresh")}
        </button>
      </div>
      {(db.loading && !s) || (bot.loading && bot.data === undefined) ? (
        <div className="mt-4">
          <Skeleton rows={3} className="h-8" />
        </div>
      ) : (
        <div className="mt-2 divide-y divide-line">
          {row(t("admin.status.db"), !db.error, db.error ? db.error : t("admin.status.checked", { time: when(s?.checkedAt ?? null) }))}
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
