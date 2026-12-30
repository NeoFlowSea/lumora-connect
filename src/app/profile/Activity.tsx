import { CalendarDays, Trophy } from "lucide-react";
import { api, statusLabel } from "../../api";
import { useApi } from "../../api/hooks";
import type { TalentProfile } from "../../api/types";
import { fmtDate, useLang } from "../../i18n";
import { Empty, ErrorNote, Skeleton, when } from "../../components/form";
import { btn } from "../../components/ui";
import { go } from "../../lib/router";
import { Section, Tag } from "./kit";

/* A participant's hackathons: results and teams. */

export function HackathonHistory({ u }: { u: TalentProfile }) {
  const { t } = useLang();
  const teams = useApi(() => api.hackathons.myTeams(), []);
  const events = useApi(() => api.hackathons.list(), []);
  const byId = new Map((events.data ?? []).map((h) => [h.id, h]));
  const rows = (teams.data ?? [])
    .map((tm) => ({ tm, h: byId.get(tm.hackathonId) }))
    .filter((r) => r.h)
    .sort((a, b) => b.h!.start.localeCompare(a.h!.start));
  const badges = u.badges.slice().reverse();
  const loading = teams.loading || events.loading;

  return (
    <Section id="history" title={t("profile.sec.history")} text={t("profile.sec.historyText")}>
      {loading ? (
        <Skeleton rows={2} className="h-16" />
      ) : badges.length === 0 && rows.length === 0 ? (
        <Empty
          icon={<Trophy size={20} />}
          title={t("profile.history.emptyTitle")}
          text={t("profile.history.empty")}
          action={
            <button type="button" onClick={() => go("#/app/competitions")} className={btn.ghost}>
              {t("profile.history.find")}
            </button>
          }
        />
      ) : (
        <div className="grid gap-5">
          {badges.length > 0 && (
            <div className="grid gap-2">
              <h3 className="text-[14px] font-medium text-mist">{t("profile.history.badges")}</h3>
              <ul className="grid gap-2">
                {badges.map((b) => (
                  <li key={b.id} className="flex items-center gap-3 rounded-lg border border-line bg-paper/30 px-3 py-2.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent">
                      <Trophy size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{b.title}</span>
                      <span className="block truncate text-[13px] text-mist">
                        {b.hackathonName}
                        {b.teamName ? `, ${t("profile.history.team", { team: b.teamName })}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] text-mist">{fmtDate(new Date(b.awardedAt), { month: "short", year: "numeric" })}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {rows.length > 0 && (
            <div className="grid gap-2">
              <h3 className="text-[14px] font-medium text-mist">{t("profile.history.teams")}</h3>
              <ul className="grid gap-2">
                {rows.map(({ tm, h }) => (
                  <li key={tm.id}>
                    <button
                      type="button"
                      onClick={() => go(`#/app/competitions/${h!.id}`)}
                      className="flex w-full items-center gap-3 rounded-lg border border-line bg-paper/30 px-3 py-2.5 text-left transition-colors hover:border-sky"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-tint text-sky">
                        <CalendarDays size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{h!.title}</span>
                        <span className="block truncate text-[13px] text-mist">
                          {t("profile.history.team", { team: tm.teamName })}
                          {tm.track ? `, ${tm.track}` : ""}, {when(h!.start, false)}
                        </span>
                      </span>
                      <span className="hidden shrink-0 sm:inline">
                        <Tag>{statusLabel(h!.status)}</Tag>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {teams.error && <ErrorNote>{teams.error}</ErrorNote>}
    </Section>
  );
}
