import { useEffect, useState, type FormEvent } from "react";
import { Check, QrCode, Search, TriangleAlert } from "lucide-react";
import { api, type PassInfo } from "../api";
import { useAction, useApi } from "../api/hooks";
import { Card, Empty, ErrorNote, Skeleton, Spinner, inputCls } from "../components/form";
import { Pill, btn, useToast } from "../components/ui";
import { locale, t } from "../i18n";
import { go, useRoute } from "../lib/router";

/* #/admin/checkin?c=<code>: entry on the day of a hackathon.
   The QR pass the bot sends opens this page; an organizer scans it with the phone camera,
   sees who it is and marks the entry. Codes can also be typed in. Below: every pass issued. */

const time = (iso: string) => new Date(iso).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function Checkin() {
  const toast = useToast();
  const { query } = useRoute();
  const [code, setCode] = useState(query.c ?? "");
  const [pass, setPass] = useState<PassInfo | null>(null);
  const list = useApi(() => api.admin.passes(), []);
  const lookup = useAction(async (c: string) => {
    const p = await api.admin.passLookup(c);
    setPass(p);
    return p;
  });
  const checkin = useAction(async (c: string) => {
    const p = await api.admin.passCheckin(c);
    setPass(p);
    list.reload();
    return p;
  });

  // opened from a QR code: look it up straight away
  useEffect(() => {
    if (query.c) void lookup.run(query.c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.c]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!c) return;
    setPass(null);
    go(`#/admin/checkin?c=${encodeURIComponent(c)}`);
  }

  const passes = list.data ?? [];
  const inside = passes.filter((p) => p.checkedInAt).length;

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-[clamp(22px,3vw,30px)]">{t("admin.pass.title")}</h1>
        <p className="mt-1 max-w-[62ch] text-[14px] text-mist">{t("admin.pass.lead")}</p>
      </div>

      <form onSubmit={submit} className="flex max-w-[520px] gap-2">
        <label className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist" />
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t("admin.pass.codePh")}
            aria-label={t("admin.pass.code")}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className={`${inputCls} pl-9 font-semibold uppercase tracking-wider`}
          />
        </label>
        <button type="submit" className={btn.ghost}>
          {t("admin.pass.find")}
        </button>
      </form>

      {lookup.pending && !pass && <Skeleton rows={1} className="h-32 max-w-[520px]" />}
      <ErrorNote>{lookup.error}</ErrorNote>

      {pass && (
        <Card className={`max-w-[520px] ${pass.checkedInAt ? "border-bad/50" : "border-good/50"}`}>
          <div className={`flex items-center gap-2 text-[15px] font-semibold ${pass.checkedInAt ? "text-bad" : "text-good"}`}>
            {pass.checkedInAt ? <TriangleAlert size={18} /> : <Check size={18} />}
            {pass.checkedInAt ? t("admin.pass.already", { time: time(pass.checkedInAt) }) : t("admin.pass.valid")}
          </div>
          <div className="mt-3 text-[22px] font-semibold leading-tight">{pass.name || (pass.username ? `@${pass.username}` : "—")}</div>
          {pass.username && pass.name && <div className="text-[14px] text-mist">@{pass.username}</div>}
          <dl className="mt-4 grid gap-1.5 text-[14px]">
            <div className="flex gap-2">
              <dt className="text-mist">{t("admin.pass.event")}:</dt>
              <dd>{pass.event ?? t("admin.pass.nextEvent")}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-mist">{t("admin.pass.team")}:</dt>
              <dd>{pass.team ?? t("admin.pass.noTeam")}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-mist">{t("admin.pass.code")}:</dt>
              <dd className="font-semibold tracking-wider">{pass.code}</dd>
            </div>
          </dl>
          {!pass.checkedInAt && (
            <button
              type="button"
              disabled={checkin.pending}
              onClick={async () => {
                if (await checkin.run(pass.code)) toast(t("admin.pass.done"));
              }}
              className={`${btn.primary} mt-5 w-full disabled:opacity-60`}
            >
              {checkin.pending && <Spinner />} {t("admin.pass.checkin")}
            </button>
          )}
          <ErrorNote>{checkin.error}</ErrorNote>
        </Card>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[17px]">
            <QrCode size={17} /> {t("admin.pass.issued")}
          </h2>
          <span className="text-[13px] text-mist">{t("admin.pass.counts", { n: passes.length, inside })}</span>
        </div>
        <div className="mt-4">
          {list.loading && !list.data ? (
            <Skeleton rows={3} className="h-12" />
          ) : passes.length === 0 ? (
            <Empty icon={<QrCode size={20} />} title={t("admin.pass.noneTitle")} text={t("admin.pass.noneText")} />
          ) : (
            <ul className="grid gap-2">
              {passes.map((p) => (
                <li key={p.code} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-[14px]">
                  <button type="button" onClick={() => go(`#/admin/checkin?c=${p.code}`)} className="min-h-11 min-w-0 text-left md:min-h-0">
                    <span className="break-words font-semibold">{p.name || `@${p.username}`}</span>
                    {p.username && p.name && <span className="text-mist"> @{p.username}</span>}
                    <span className="block text-[12px] text-mist">
                      {p.code} · {p.event ?? t("admin.pass.nextEvent")} · {time(p.issuedAt)}
                    </span>
                  </button>
                  {p.checkedInAt ? <Pill tone="good">{t("admin.pass.inside")}</Pill> : <Pill tone="line">{t("admin.pass.notYet")}</Pill>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
}
