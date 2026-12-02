import { useState } from "react";
import { MessageSquareText, Send } from "lucide-react";
import { staff } from "../../api/staff";
import { useAction, useApi } from "../../api/hooks";
import { Card, ErrorNote, Select, Spinner, Textarea } from "../../components/form";
import { btn, useToast } from "../../components/ui";
import { t } from "../../i18n";

/* On an event's teams page: a message from the bot to the event's people, and the survey after
   the event with its results. Both go through the bot queue (supabase/migrations/0008). */

type Audience = "all" | "confirmed" | "leads" | "arrived";

export function BotTools({ hid, finished }: { hid: string; finished: boolean }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Broadcast hid={hid} />
      <Survey hid={hid} finished={finished} />
    </div>
  );
}

function Broadcast({ hid }: { hid: string }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [audience, setAudience] = useState<Audience>("all");
  const [sure, setSure] = useState(false);
  const send = useAction(async () => staff.broadcast(hid, audience, text));

  return (
    <Card className="min-w-0">
      <h2 className="flex items-center gap-2 text-[17px]">
        <Send size={17} /> {t("admin.bot.broadcastTitle")}
      </h2>
      <p className="mt-1 text-[13px] text-mist">{t("admin.bot.broadcastLead")}</p>
      <div className="mt-4 grid gap-3">
        <Textarea
          id="bot-broadcast"
          rows={4}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setSure(false);
          }}
          placeholder={t("admin.bot.broadcastPh")}
          aria-label={t("admin.bot.broadcastTitle")}
          maxLength={3500}
        />
        <Select
          aria-label={t("admin.bot.audience")}
          value={audience}
          onChange={(e) => {
            setAudience(e.target.value as Audience);
            setSure(false);
          }}
          options={(["all", "confirmed", "leads", "arrived"] as Audience[]).map((a) => ({ value: a, label: t(`admin.bot.aud.${a}`) }))}
        />
        <ErrorNote>{send.error}</ErrorNote>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={send.pending || !text.trim()}
            onClick={async () => {
              if (!sure) return setSure(true);
              const n = await send.run();
              if (n !== undefined) {
                toast(t("admin.bot.sent", { n }));
                setText("");
                setSure(false);
              }
            }}
            className={`${sure ? btn.primary : btn.ghost} disabled:opacity-50`}
          >
            {send.pending && <Spinner />} {sure ? t("admin.bot.sendSure") : t("admin.bot.send")}
          </button>
          {sure && (
            <button type="button" onClick={() => setSure(false)} className="min-h-11 text-[14px] text-mist hover:text-ink">
              {t("common.action.cancel")}
            </button>
          )}
        </div>
      </div>
    </Card>
  );
}

function Survey({ hid, finished }: { hid: string; finished: boolean }) {
  const toast = useToast();
  const [sure, setSure] = useState(false);
  const summary = useApi(() => staff.surveySummary(hid), [hid]);
  const send = useAction(async () => staff.survey(hid));
  const s = summary.data;
  const q3 = s?.q3 ?? {};

  return (
    <Card className="min-w-0">
      <h2 className="flex items-center gap-2 text-[17px]">
        <MessageSquareText size={17} /> {t("admin.bot.surveyTitle")}
      </h2>
      <p className="mt-1 text-[13px] text-mist">{t("admin.bot.surveyLead")}</p>
      {s && s.people > 0 ? (
        <dl className="mt-4 grid gap-2 text-[14px]">
          <div className="flex justify-between gap-3">
            <dt className="text-mist">{t("admin.bot.answered")}</dt>
            <dd className="font-semibold tabular-nums">{s.people}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-mist">{t("admin.bot.q1")}</dt>
            <dd className="font-semibold tabular-nums">{s.q1.avg ?? "—"} / 5</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-mist">{t("admin.bot.q2")}</dt>
            <dd className="font-semibold tabular-nums">{s.q2.avg ?? "—"} / 5</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-mist">{t("admin.bot.q3")}</dt>
            <dd className="tabular-nums">{t("admin.bot.q3v", { yes: q3.yes ?? 0, maybe: q3.maybe ?? 0, no: q3.no ?? 0 })}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-4 text-[14px] text-mist">{t("admin.bot.noAnswers")}</p>
      )}
      <ErrorNote>{send.error}</ErrorNote>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={send.pending}
          onClick={async () => {
            if (!sure) return setSure(true);
            const n = await send.run();
            if (n !== undefined) {
              toast(t("admin.bot.surveySent", { n }));
              setSure(false);
              summary.reload();
            }
          }}
          className={`${sure ? btn.primary : btn.ghost} disabled:opacity-50`}
        >
          {send.pending && <Spinner />} {sure ? t("admin.bot.sendSure") : t("admin.bot.surveySend")}
        </button>
        {!finished && !sure && <span className="text-[13px] text-mist">{t("admin.bot.surveyWhen")}</span>}
        {sure && (
          <button type="button" onClick={() => setSure(false)} className="min-h-11 text-[14px] text-mist hover:text-ink">
            {t("common.action.cancel")}
          </button>
        )}
      </div>
    </Card>
  );
}
