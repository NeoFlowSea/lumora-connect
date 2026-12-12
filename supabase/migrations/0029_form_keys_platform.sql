-- 0029: Google Form answers, second check (owner, 12 Dec 2026).
-- 1. Someone in the team changed the sheet's first column to show only the date, so the
--    timestamp can no longer tell answers apart. An answer is now known by what it says: city,
--    lead's Telegram, team name and member list (md5), plus "#2", "#3" for exact copies. Times
--    already stored are kept when the sheet now gives only the date.
-- 2. form_checks.test: an answer that is a test (the organizers' own), left out of the numbers.
-- 3. adm_form_entries also returns who is already on the platform: Telegram usernames with an
--    account, and people in a team of the 13 December rounds.
-- The sheet is still only read, never written.

alter table public.form_checks add column if not exists test boolean not null default false;

create or replace function public.form_base_key(city text, tg text, team text, members text) returns text
language sql immutable as $$
  select md5(coalesce(city, '') || '|' || lower(trim(leading '@' from trim(coalesce(tg, '')))) || '|'
    || lower(trim(coalesce(team, ''))) || '|' || trim(coalesce(members, '')))
$$;

-- re-key what is stored now; the hand checks move with their answers
with k as (
  select id, row_key as old_key,
    form_base_key(city, lead_tg, team_name, members_raw)
      || case when row_number() over (partition by form_base_key(city, lead_tg, team_name, members_raw) order by submitted_at, id) > 1
              then '#' || row_number() over (partition by form_base_key(city, lead_tg, team_name, members_raw) order by submitted_at, id) else '' end as new_key
  from public.form_entries
)
update public.form_checks c set row_key = k.new_key from k where c.row_key = k.old_key;

with k as (
  select id,
    form_base_key(city, lead_tg, team_name, members_raw)
      || case when row_number() over (partition by form_base_key(city, lead_tg, team_name, members_raw) order by submitted_at, id) > 1
              then '#' || row_number() over (partition by form_base_key(city, lead_tg, team_name, members_raw) order by submitted_at, id) else '' end as new_key
  from public.form_entries
)
update public.form_entries f set row_key = k.new_key from k where f.id = k.id;

create or replace function public.form_sync_apply() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s form_sync;
  res record;
  j jsonb;
  r jsonb;
  c jsonb;
  n int := 0;
  started timestamptz := clock_timestamp();
  ev text;
  city_v text;
  ts text;
  at timestamptz;
  base text;
  seen jsonb := '{}'::jsonb;
  k int;
begin
  select * into s from form_sync where id = 1;
  if s.request_id is null then return jsonb_build_object('status', 'idle'); end if;
  select status_code, content, error_msg, timed_out into res from net._http_response where id = s.request_id;
  if not found then return jsonb_build_object('status', 'pending'); end if;
  if res.timed_out or res.status_code is distinct from 200 then
    update form_sync set error = coalesce(res.error_msg, 'HTTP ' || coalesce(res.status_code::text, '?')), request_id = null where id = 1;
    return jsonb_build_object('status', 'failed', 'error', coalesce(res.error_msg, 'HTTP ' || coalesce(res.status_code::text, '?')));
  end if;
  j := substring(res.content from '\((.*)\)')::jsonb;
  if j is null or j->>'status' <> 'ok' then
    update form_sync set error = 'bad sheet answer', request_id = null where id = 1;
    return jsonb_build_object('status', 'failed', 'error', 'bad sheet answer');
  end if;

  for r in select * from jsonb_array_elements(coalesce(j->'table'->'rows', '[]'::jsonb)) loop
    c := r->'c';
    ts := coalesce(c->0->>'f', '');
    if ts = '' then continue; end if;
    -- "07.12.2026 21:37:18" or, since the column was reformatted, just "07.12.2026"
    at := (case when ts like '%:%' then to_timestamp(ts, 'DD.MM.YYYY HH24:MI:SS') else to_timestamp(ts, 'DD.MM.YYYY') end)::timestamp at time zone 'Asia/Tashkent';
    city_v := coalesce(c->1->>'v', '');
    ev := case
      when city_v ilike '%tashkent%' or city_v ilike '%toshkent%' then 'r-tashkent-2026-12'
      when city_v ilike '%namangan%' then 'r-namangan-2026-12'
      when city_v ilike '%surx%' or city_v ilike '%surkh%' then 'r-surkhandarya-2026-12'
      else null end;
    base := form_base_key(city_v, c->4->>'v', c->6->>'v', c->7->>'v');
    k := coalesce((seen->>base)::int, 0) + 1;
    seen := seen || jsonb_build_object(base, k);
    insert into form_entries as f (row_key, hackathon_id, city, submitted_at, has_team, lead_name, lead_tg, phone,
      team_name, members_raw, experience, motivation, raw, synced_at)
    values (
      base || case when k > 1 then '#' || k else '' end,
      ev, city_v, at,
      case when coalesce(c->2->>'v', '') ilike 'yes%' then true when coalesce(c->2->>'v', '') = '' then null else false end,
      trim(coalesce(c->3->>'v', '')), trim(coalesce(c->4->>'v', '')), trim(coalesce(c->5->>'v', '')),
      trim(coalesce(c->6->>'v', '')), trim(coalesce(c->7->>'v', '')),
      trim(coalesce(c->8->>'v', '')), trim(coalesce(c->9->>'v', '')),
      c, started)
    on conflict (row_key) do update set
      hackathon_id = excluded.hackathon_id, city = excluded.city,
      -- keep the exact time we already have when the sheet now shows only the same day
      submitted_at = case
        when (excluded.submitted_at at time zone 'Asia/Tashkent')::time = '00:00'
         and (f.submitted_at at time zone 'Asia/Tashkent')::date = (excluded.submitted_at at time zone 'Asia/Tashkent')::date
        then f.submitted_at else excluded.submitted_at end,
      has_team = excluded.has_team, lead_name = excluded.lead_name, lead_tg = excluded.lead_tg, phone = excluded.phone,
      team_name = excluded.team_name, members_raw = excluded.members_raw, experience = excluded.experience,
      motivation = excluded.motivation, raw = excluded.raw, synced_at = excluded.synced_at;
    n := n + 1;
  end loop;

  if n > 0 then delete from form_entries where synced_at < started; end if;
  update form_sync set finished_at = now(), rows = n, request_id = null, error = null where id = 1;
  return jsonb_build_object('status', 'done', 'rows', n);
end $$;
revoke all on function public.form_sync_apply() from public, anon, authenticated;

create or replace function public.adm_form_entries() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin(false);
  return jsonb_build_object(
    'sync', (select jsonb_build_object('finishedAt', finished_at, 'rows', rows, 'error', error) from form_sync where id = 1),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'hackathonId', f.hackathon_id, 'city', f.city, 'submittedAt', f.submitted_at, 'hasTeam', f.has_team,
        'leadName', f.lead_name, 'leadTg', f.lead_tg, 'phone', f.phone, 'teamName', f.team_name,
        'membersRaw', f.members_raw, 'experience', f.experience, 'motivation', f.motivation,
        'checked', c.row_key is not null, 'checkedMembers', c.members, 'test', coalesce(c.test, false)
      ) order by f.submitted_at)
      from form_entries f left join form_checks c on c.row_key = f.row_key), '[]'::jsonb),
    -- who is on the platform, by Telegram username: an account, and a team of the 13 December rounds
    'platform', coalesce((
      select jsonb_agg(jsonb_build_object('u', u, 'account', account, 'team', team, 'hid', hid))
      from (
        select lower(x.u) as u, bool_or(x.account) as account, max(x.team) as team, max(x.hid) as hid
        from (
          select l.username as u, true as account, null::text as team, null::text as hid
          from tg_links l where l.username is not null
          union all
          select m.username, m.user_id is not null, t.data ->> 'teamName', m.hackathon_id
          from team_members m join teams t on t.id = m.team_id
          where m.username is not null and m.declined_at is null
            and m.hackathon_id in ('r-tashkent-2026-12', 'r-namangan-2026-12', 'r-surkhandarya-2026-12')
        ) x group by lower(x.u)
      ) p), '[]'::jsonb));
end $$;
