import { BotUsage, SystemStatus } from "./SystemStatus";
import { CalendarPlus, ScrollText } from "lucide-react";
import { api, statsNow } from "../api";
import { useApi, useSession } from "../api/hooks";
import { Card, Empty, Skeleton, ago } from "../components/form";
import { btn } from "../components/ui";
import { locale, t, tp } from "../i18n";
import { go } from "../lib/router";
import { AdminHeader } from "./AdminShell";
import { ActionPill } from "./Audit";

export function Overview() {
  useSession(); // keeps statsNow() fresh on every DB change
  const s = statsNow();
  const audit = useApi(() => api.admin.audit(), []);
  const num = (n: number) => n.toLocaleString(locale());

  const cards: { key: string; value: number; href: string }[] = [
    { key: "talents", value: s.talents, href: "#/admin/users" },
    { key: "events", value: s.events, href: "#/admin/events" },
    { key: "cities", value: s.cities, href: "#/admin/events" },
    { key: "teams", value: s.teams, href: "#/admin/events" },
  ];

  return (
    <div>
      <AdminHeader
        title={t("admin.overview.title")}
        text={t("admin.overview.lead")}
        action={
          <button onClick={() => go("#/admin/events/new")} className={btn.primary}>
            <CalendarPlus size={17} /> {t("admin.events.create")}
          </button>
        }
      />

      <SystemStatus />
      <BotUsage />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <button key={c.key} onClick={() => go(c.href)} className="min-w-0 rounded-xl border border-line bg-surface p-4 text-left transition-colors hover:border-sky">
            <div className="text-[24px] font-semibold leading-none">{num(c.value)}</div>
            <div className="mt-2 text-[13px] text-mist">{t(`admin.overview.stat.${c.key}`)}</div>
          </button>
        ))}
      </div>

      <div className="mt-6">
        <Card className="min-w-0">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[17px]">{t("admin.overview.recent")}</h2>
            <button onClick={() => go("#/admin/audit")} className="min-h-11 text-[13px] font-semibold text-sky hover:underline">
              {t("admin.overview.fullLog")}
            </button>
          </div>
          {audit.loading ? (
            <div className="mt-4">
              <Skeleton rows={3} className="h-12" />
            </div>
          ) : !audit.data?.length ? (
            <div className="mt-4">
              <Empty icon={<ScrollText size={20} />} title={t("admin.overview.noActions")} />
            </div>
          ) : (
            <ul className="mt-3 grid gap-3">
              {audit.data.slice(0, 6).map((a) => (
                <li key={a.id} className="grid min-w-0 gap-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <ActionPill action={a.action} />
                    <span className="min-w-0 break-words text-[14px] font-semibold">{a.target}</span>
                  </div>
                  <div className="text-[12px] text-mist">
                    {a.actorName}, {ago(a.at)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <p className="mt-6 text-[12px] text-mist">{tp("admin.overview.footnote", s.talents + s.companies)}</p>
    </div>
  );
}
