import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, QrCode, Search, TriangleAlert, Users } from "lucide-react";
import { api, type PassInfo } from "../api";
import { staff, type DeskTeam, type PoolPerson } from "../api/staff";
import { useAction, useApi } from "../api/hooks";
import { Card, Empty, ErrorNote, Input, Select, Skeleton, Spinner, inputCls } from "../components/form";
import { Pill, btn, useToast } from "../components/ui";
import { cityLabel, fmtDate, t } from "../i18n";
import { go, useRoute } from "../lib/router";

/* #/admin/checkin: the registration desk on the day of a hackathon (admins and volunteers).
   - A QR pass from the bot opens this page with ?c=<code>; the desk checks it and marks the entry.
   - Teams of the event: tick who came, search by team, name or @username.
   - People from incomplete teams go to the merge group; from there the desk makes new teams or
     adds people to another team.
   Database side: supabase/migrations/0008 (desk_* functions). */

const time = (iso: string) => fmtDate(new Date(iso), { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });
const PASS = /^[A-Z2-9]{8}$/;

export function Checkin() {
  const { query } = useRoute();
  const events = useApi(() => staff.events(), []);
  const [hid, setHid] = useState("");
  useEffect(() => {
    if (!hid && events.data?.length) setHid(events.data[0].id);
  }, [events.data, hid]);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-[clamp(22px,3vw,30px)]">{t("admin.desk.title")}</h1>
        <p className="mt-1 max-w-[66ch] text-[14px] text-mist">{t("admin.desk.lead")}</p>
      </div>
      <PassCheck initial={query.c ?? ""} />
      {events.loading && !events.data ? (
        <Skeleton rows={2} className="h-24" />
      ) : !events.data?.length ? (
        <Empty icon={<Users size={20} />} title={t("admin.desk.noEvents")} text={t("admin.desk.noEventsText")} />
      ) : (
        <>
          {events.data.length > 1 && (
            <div className="max-w-[420px]">
              <Select aria-label={t("admin.desk.event")} value={hid} onChange={(e) => setHid(e.target.value)} options={events.data.map((e) => ({ value: e.id, label: [e.title, e.city ? cityLabel(e.city) : ""].filter(Boolean).join(" · ") }))} />
            </div>
          )}
          {hid && <Desk key={hid} hid={hid} />}
        </>
      )}
      <PassList />
    </div>
  );
}

/* ---------- what a person is good at, for balanced teams ---------- */

const STRENGTHS = ["Frontend", "Backend", "Mobile", "UI/UX", "Data & AI", "Product", "Pitch"];

/** the note next to a person in the merge group: shown as a tag, changed in place */
function StrengthNote({ p, busy, run }: { p: PoolPerson; busy: boolean; run: (f: () => Promise<unknown>, done: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(p.note ?? "");
  useEffect(() => setText(p.note ?? ""), [p.note]);

  function save(e?: FormEvent) {
    e?.preventDefault();
    run(() => staff.note(p.id, text), t("admin.desk.noteSaved"));
    setEditing(false);
  }

  if (!editing)
    return (
      <div className="ml-8 flex flex-wrap items-center gap-2">
        {p.note ? <Pill tone="tint">{p.note}</Pill> : null}
        <button type="button" onClick={() => setEditing(true)} className="min-h-9 text-[13px] font-semibold text-sky hover:underline">
          {p.note ? t("admin.desk.noteEdit") : t("admin.desk.noteAdd")}
        </button>
      </div>
    );

  return (
    <form onSubmit={save} className="ml-8 grid gap-2">
      <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={120} autoFocus placeholder={t("admin.desk.notePh")} aria-label={t("admin.desk.noteAdd")} />
      {/* quick picks: one tap adds the word */}
      <div className="flex flex-wrap gap-1.5">
        {STRENGTHS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setText((v) => (v.toLowerCase().includes(s.toLowerCase()) ? v : v.trim() ? `${v.trim()}, ${s}` : s))}
            className="min-h-9 rounded-md border border-line px-2 text-[12px] hover:border-sky"
          >
            {s}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={`${btn.sm} min-h-11 bg-blue text-white hover:bg-blue-deep disabled:opacity-60 md:min-h-9`}>
          {t("admin.desk.noteSave")}
        </button>
        <button
          type="button"
          onClick={() => {
            setText(p.note ?? "");
            setEditing(false);
          }}
          className={`${btn.sm} min-h-11 border border-line md:min-h-9`}
        >
          {t("admin.teams.cancel")}
        </button>
      </div>
    </form>
  );
}

/* ---------- QR pass ---------- */

function PassCheck({ initial }: { initial: string }) {
  const toast = useToast();
  const [code, setCode] = useState(initial);
  const [pass, setPass] = useState<PassInfo | null>(null);
  const lookup = useAction(async (c: string) => {
    const p = await api.admin.passLookup(c);
    setPass(p);
    return p;
  });
  const checkin = useAction(async (c: string) => {
    const p = await api.admin.passCheckin(c);
    setPass(p);
    return p;
  });
  useEffect(() => {
    if (initial) void lookup.run(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!c) return;
    setPass(null);
    go(`#/admin/checkin?c=${encodeURIComponent(c)}`);
  }

  return (
    <div className="grid max-w-[560px] gap-3">
      <form onSubmit={submit} className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <QrCode size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist" />
          <input
            id="desk-pass"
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
      {lookup.pending && !pass && <Skeleton rows={1} className="h-28" />}
      <ErrorNote>{lookup.error}</ErrorNote>
      {pass && (
        <Card className={pass.checkedInAt ? "border-bad/50" : "border-good/50"}>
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
    </div>
  );
}

/* ---------- teams and the merge group ---------- */

function Desk({ hid }: { hid: string }) {
  const toast = useToast();
  const [nonce, setNonce] = useState(0);
  const refresh = () => setNonce((n) => n + 1);
  const teams = useApi(() => staff.search(hid, ""), [hid, nonce]);
  const pool = useApi(() => staff.poolList(hid), [hid, nonce]);
  const [q, setQ] = useState("");
  const act = useAction(async (f: () => Promise<unknown>) => {
    await f();
    refresh();
    return true;
  });

  const list = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^@/, "");
    const all = teams.data ?? [];
    if (!s) return all;
    return all.filter((x) => x.name.toLowerCase().includes(s) || x.members.some((m) => m.name.toLowerCase().includes(s) || (m.username ?? "").includes(s)));
  }, [teams.data, q]);

  const people = (teams.data ?? []).flatMap((x) => x.members);
  const came = people.filter((m) => m.arrivedAt).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[17px]">
            <Users size={17} /> {t("admin.desk.teams")}
          </h2>
          <span className="text-[13px] text-mist">{t("admin.desk.counts", { came, all: people.length, teams: teams.data?.length ?? 0 })}</span>
        </div>
        <label className="relative mt-4 block">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist" />
          <input id="desk-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("admin.desk.searchPh")} aria-label={t("admin.desk.searchPh")} className={`${inputCls} pl-9`} />
        </label>
        {PASS.test(q.trim().toUpperCase()) && (
          <button type="button" onClick={() => go(`#/admin/checkin?c=${q.trim().toUpperCase()}`)} className="mt-2 min-h-11 text-[14px] font-semibold text-sky hover:underline">
            {t("admin.desk.checkCode", { code: q.trim().toUpperCase() })}
          </button>
        )}
        <ErrorNote>{act.error}</ErrorNote>
        <div className="mt-4">
          {teams.loading && !teams.data ? (
            <Skeleton rows={3} className="h-28" />
          ) : list.length === 0 ? (
            <p className="py-6 text-center text-[14px] text-mist">{teams.data?.length ? t("admin.desk.noMatch") : t("admin.desk.noTeams")}</p>
          ) : (
            <ul className="grid gap-3">
              {list.map((x) => (
                <TeamCard key={x.id} team={x} busy={act.pending} run={(f) => act.run(f)} />
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Pool hid={hid} pool={pool.data ?? []} loading={pool.loading && !pool.data} teams={teams.data ?? []} busy={act.pending} run={(f, done) => act.run(f).then((ok) => ok && toast(done))} />
    </div>
  );
}

function TeamCard({ team, busy, run }: { team: DeskTeam; busy: boolean; run: (f: () => Promise<unknown>) => void }) {
  const came = team.members.filter((m) => m.arrivedAt);
  const missing = team.members.filter((m) => !m.arrivedAt);
  return (
    <li className="min-w-0 rounded-lg border border-line bg-paper/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="break-words text-[16px] font-semibold">{team.name}</div>
          <div className="mt-0.5 text-[13px] text-mist">{t("admin.desk.teamCame", { n: came.length, all: team.members.length })}</div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {team.confirmedAt && <Pill tone="good">{t("admin.teams.stConfirmed")}</Pill>}
          {team.mergeOk && <Pill tone="blue">{t("admin.teams.stMerge")}</Pill>}
          {team.madeAtDesk && <Pill tone="line">{t("admin.desk.madeHere")}</Pill>}
        </div>
      </div>
      <ul className="mt-3 grid gap-1">
        {team.members.map((m) => (
          <li key={m.id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-[14px]">
              <input
                type="checkbox"
                checked={!!m.arrivedAt}
                disabled={busy}
                onChange={(e) => run(() => staff.arrive([m.id], e.target.checked))}
                className="h-5 w-5 shrink-0 cursor-pointer accent-blue"
              />
              <span className="min-w-0 break-words">
                {m.name || `@${m.username}`}
                {m.name && m.username && <span className="text-mist"> @{m.username}</span>}
                {m.isLead && <span className="ml-1.5 text-[12px] text-sky">{t("app.team.lead")}</span>}
              </span>
            </label>
            {m.pooledAt ? (
              <button type="button" disabled={busy} onClick={() => run(() => staff.pool([m.id], false))} className="min-h-11 text-[13px] font-semibold text-sky hover:underline md:min-h-8">
                {t("admin.desk.inPool")}
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => run(() => staff.pool([m.id], true))} className="min-h-11 text-[13px] text-mist hover:text-ink md:min-h-8">
                {t("admin.desk.toPool")}
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {missing.length > 0 && (
          <button type="button" disabled={busy} onClick={() => run(() => staff.arrive(missing.map((m) => m.id), true))} className={`${btn.sm} min-h-11 border border-line hover:border-sky md:min-h-9`}>
            <Check size={14} /> {t("admin.desk.allCame")}
          </button>
        )}
        {came.length > 0 && missing.length > 0 && (
          <button type="button" disabled={busy} onClick={() => run(() => staff.pool(came.map((m) => m.id), true))} className={`${btn.sm} min-h-11 border border-line hover:border-sky md:min-h-9`}>
            {t("admin.desk.poolCame")}
          </button>
        )}
      </div>
    </li>
  );
}

function Pool({
  hid,
  pool,
  loading,
  teams,
  busy,
  run,
}: {
  hid: string;
  pool: PoolPerson[];
  loading: boolean;
  teams: DeskTeam[];
  busy: boolean;
  run: (f: () => Promise<unknown>, done: string) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const ids = picked.filter((id) => pool.some((p) => p.id === id));
  const toggle = (id: string) => setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <Card className="min-w-0 xl:sticky xl:top-24 xl:self-start">
      <h2 className="text-[17px]">{t("admin.desk.poolTitle")}</h2>
      <p className="mt-1 text-[13px] text-mist">{t("admin.desk.poolLead")}</p>
      <div className="mt-4">
        {loading ? (
          <Skeleton rows={2} className="h-10" />
        ) : pool.length === 0 ? (
          <p className="text-[14px] text-mist">{t("admin.desk.poolEmpty")}</p>
        ) : (
          <ul className="grid gap-1">
            {pool.map((p) => (
              <li key={p.id} className="border-b border-line pb-2 last:border-b-0">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14px]">
                  <input type="checkbox" checked={ids.includes(p.id)} onChange={() => toggle(p.id)} className="h-5 w-5 shrink-0 cursor-pointer accent-blue" />
                  <span className="min-w-0 break-words">
                    {p.name || `@${p.username}`}
                    <span className="block text-[12px] text-mist">
                      {t("admin.desk.from", { team: p.teamName })}
                      {p.arrivedAt ? "" : ` · ${t("admin.desk.notHere")}`}
                    </span>
                  </span>
                </label>
                <StrengthNote p={p} busy={busy} run={run} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {pool.length > 0 && (
        <div className="mt-5 grid gap-4 border-t border-line pt-4">
          <p className="text-[13px] text-mist">{t("admin.desk.picked", { n: ids.length })}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!ids.length || !name.trim()) return;
              run(() => staff.makeTeam(hid, ids, name.trim()), t("admin.desk.made", { name: name.trim() }));
              setPicked([]);
              setName("");
            }}
            className="grid gap-2"
          >
            <Input id="desk-new-team" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("admin.desk.newTeamPh")} aria-label={t("admin.desk.newTeamPh")} maxLength={60} />
            <button type="submit" disabled={busy || !ids.length || !name.trim()} className={`${btn.primary} disabled:opacity-50`}>
              {busy && <Spinner />} {t("admin.desk.makeTeam")}
            </button>
          </form>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!ids.length || !target) return;
              const tn = teams.find((x) => x.id === target)?.name ?? "";
              run(() => staff.move(ids, target), t("admin.desk.moved", { name: tn }));
              setPicked([]);
            }}
            className="grid gap-2"
          >
            <Select
              aria-label={t("admin.desk.toTeam")}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              options={[{ value: "", label: t("admin.desk.toTeam") }, ...teams.map((x) => ({ value: x.id, label: `${x.name} (${x.members.length})` }))]}
            />
            <button type="submit" disabled={busy || !ids.length || !target} className={`${btn.ghost} disabled:opacity-50`}>
              {t("admin.desk.addToTeam")}
            </button>
          </form>
        </div>
      )}
    </Card>
  );
}

/* ---------- passes issued ---------- */

function PassList() {
  const list = useApi(() => api.admin.passes(), []);
  const passes = list.data ?? [];
  const inside = passes.filter((p) => p.checkedInAt).length;
  return (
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
  );
}
