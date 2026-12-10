-- 0023: the 13 December rounds as Lumora announced them (Telegram post and Google Form, owner 11 Dec
-- 2026): all three on 13 December, Samsung partners all three, venues School 21 (Tashkent), NIS AI
-- School (Namangan) and Presidential School (Surkhandarya), cash prize of up to 5,000,000 so'm,
-- special gifts from Samsung, a RoniPizza pizza party in Tashkent, teams of 4-5.
--
-- And a separate store for the Google Form answers ("LUMORA IT Case 13 December (Ответы)"). It is
-- not linked to platform accounts, teams or the bot (owner: "keep it separate for now"). The sheet
-- is only read, never written: the database fetches the sheet's public JSON view with pg_net and
-- mirrors it into form_entries. Only admins (moderator, super) can read it.

-- ------------------------------------------------------------------ the three events

update public.hackathons h set data = h.data || jsonb_build_object(
    'title', 'Lumora × Samsung · ' || v.city_title,
    'venue', v.venue,
    'sponsors', '["Samsung"]'::jsonb,
    'short', 'One-day IT case competition with Samsung in ' || v.city_title || ': solve a real case in a team of 4-5, pitch it to the judges and compete for a cash prize of up to 5,000,000 so''m. Free.',
    'description', 'Lumora brings its IT Case Competition, together with Samsung, to ' || v.city_title || '. Teams of 4-5 students solve a real-world technology case in one day and pitch it to the judges.

How it works
1. Get your case: a real problem in IT, business or technology from a partner company.
2. Work with your team: analyse the problem and build a practical solution.
3. Prepare your pitch: explain your idea, how it works and why it matters.
4. Present to the judges: defend your solution, answer questions and get feedback.

What you get
• A cash prize of up to 5,000,000 so''m
• Special gifts from Samsung' || v.extra || '
• Hands-on experience solving a real problem
• Feedback from the judges
• Connections with other motivated students

Teams of 4-5. You can also apply on your own, but teams have a better chance. The strongest teams are selected by motivation, skills and creativity; registration closes on 12 December at 23:59.

Partners: SQB Ventures, Yoshlar Ventures, Aloqa Ventures, UZ Combinator.

Participation is free.',
    'regClose', '2026-12-12T23:59',
    'updatedAt', now())
from (values
  ('r-tashkent-2026-12', 'Tashkent', 'School 21', '
• Pizza party from RoniPizza'),
  ('r-namangan-2026-12', 'Namangan', 'NIS AI School', ''),
  ('r-surkhandarya-2026-12', 'Surkhandarya', 'Presidential School', '')
) as v(id, city_title, venue, extra)
where h.id = v.id;

-- ------------------------------------------------------------------ Google Form answers

create table if not exists public.form_entries (
  id bigserial primary key,
  -- the answer's timestamp and the lead's Telegram: one row of the sheet
  row_key text not null unique,
  hackathon_id text,
  city text not null default '',
  submitted_at timestamptz,
  has_team boolean,
  lead_name text not null default '',
  lead_tg text not null default '',
  phone text not null default '',
  team_name text not null default '',
  members_raw text not null default '',
  experience text not null default '',
  motivation text not null default '',
  raw jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now()
);
alter table public.form_entries enable row level security;
revoke all on public.form_entries from anon, authenticated;

create table if not exists public.form_sync (
  id int primary key default 1 check (id = 1),
  sheet_url text not null,
  request_id bigint,
  requested_at timestamptz,
  finished_at timestamptz,
  rows int,
  error text
);
alter table public.form_sync enable row level security;
revoke all on public.form_sync from anon, authenticated;

-- the sheet's address is not kept in this public repository (the answers hold people's phones and
-- usernames): it is set once in the Supabase SQL editor with
--   update public.form_sync set sheet_url = '<gviz JSON URL of the sheet>' where id = 1;
insert into public.form_sync (id, sheet_url) values (1, '') on conflict (id) do nothing;

-- step 1: ask pg_net to fetch the sheet (the answer arrives a moment later)
create or replace function public.form_sync_request() returns jsonb
language plpgsql security definer set search_path = public as $$
declare req bigint;
begin
  if coalesce((select sheet_url from form_sync where id = 1), '') = '' then
    return jsonb_build_object('status', 'failed', 'error', 'no sheet address');
  end if;
  select net.http_get(url := sheet_url, timeout_milliseconds := 20000) into req from form_sync where id = 1;
  update form_sync set request_id = req, requested_at = now(), error = null where id = 1;
  return jsonb_build_object('status', 'requested');
end $$;

-- step 2: read the fetched sheet and mirror it into form_entries
create or replace function public.form_sync_apply() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s form_sync;
  res record;
  body text;
  j jsonb;
  r jsonb;
  c jsonb;
  n int := 0;
  started timestamptz := clock_timestamp();
  ev text;
  city_v text;
  ts text;
begin
  select * into s from form_sync where id = 1;
  if s.request_id is null then return jsonb_build_object('status', 'idle'); end if;
  select status_code, content, error_msg, timed_out into res from net._http_response where id = s.request_id;
  if not found then return jsonb_build_object('status', 'pending'); end if;
  if res.timed_out or res.status_code is distinct from 200 then
    update form_sync set error = coalesce(res.error_msg, 'HTTP ' || coalesce(res.status_code::text, '?')), request_id = null where id = 1;
    return jsonb_build_object('status', 'failed', 'error', coalesce(res.error_msg, 'HTTP ' || coalesce(res.status_code::text, '?')));
  end if;
  body := res.content;
  -- the JSON view is wrapped in "google.visualization.Query.setResponse( ... );"
  j := substring(body from '\((.*)\)')::jsonb;
  if j is null or j->>'status' <> 'ok' then
    update form_sync set error = 'bad sheet answer', request_id = null where id = 1;
    return jsonb_build_object('status', 'failed', 'error', 'bad sheet answer');
  end if;

  for r in select * from jsonb_array_elements(coalesce(j->'table'->'rows', '[]'::jsonb)) loop
    c := r->'c';
    ts := coalesce(c->0->>'f', '');
    if ts = '' then continue; end if;
    city_v := coalesce(c->1->>'v', '');
    ev := case
      when city_v ilike '%tashkent%' or city_v ilike '%toshkent%' then 'r-tashkent-2026-12'
      when city_v ilike '%namangan%' then 'r-namangan-2026-12'
      when city_v ilike '%surx%' or city_v ilike '%surkh%' then 'r-surkhandarya-2026-12'
      else null end;
    insert into form_entries as f (row_key, hackathon_id, city, submitted_at, has_team, lead_name, lead_tg, phone,
      team_name, members_raw, experience, motivation, raw, synced_at)
    values (
      ts || '|' || lower(trim(leading '@' from trim(coalesce(c->4->>'v', '')))),
      ev, city_v,
      to_timestamp(ts, 'DD.MM.YYYY HH24:MI:SS')::timestamp at time zone 'Asia/Tashkent',
      case when coalesce(c->2->>'v', '') ilike 'yes%' then true when coalesce(c->2->>'v', '') = '' then null else false end,
      trim(coalesce(c->3->>'v', '')), trim(coalesce(c->4->>'v', '')), trim(coalesce(c->5->>'v', '')),
      trim(coalesce(c->6->>'v', '')), trim(coalesce(c->7->>'v', '')),
      trim(coalesce(c->8->>'v', '')), trim(coalesce(c->9->>'v', '')),
      c, started)
    on conflict (row_key) do update set
      hackathon_id = excluded.hackathon_id, city = excluded.city, submitted_at = excluded.submitted_at,
      has_team = excluded.has_team, lead_name = excluded.lead_name, lead_tg = excluded.lead_tg, phone = excluded.phone,
      team_name = excluded.team_name, members_raw = excluded.members_raw, experience = excluded.experience,
      motivation = excluded.motivation, raw = excluded.raw, synced_at = excluded.synced_at;
    n := n + 1;
  end loop;

  -- the sheet is the source: answers that are no longer in it go here too (never on an empty answer)
  if n > 0 then delete from form_entries where synced_at < started; end if;
  update form_sync set finished_at = now(), rows = n, request_id = null, error = null where id = 1;
  return jsonb_build_object('status', 'done', 'rows', n);
end $$;

revoke all on function public.form_sync_request() from public, anon, authenticated;
revoke all on function public.form_sync_apply() from public, anon, authenticated;

-- what the admin page calls
create or replace function public.adm_form_sync(step text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin(false);
  if step = 'start' then return form_sync_request(); end if;
  return form_sync_apply();
end $$;

create or replace function public.adm_form_entries() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin(false);
  return jsonb_build_object(
    'sync', (select jsonb_build_object('finishedAt', finished_at, 'rows', rows, 'error', error) from form_sync where id = 1),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'hackathonId', hackathon_id, 'city', city, 'submittedAt', submitted_at, 'hasTeam', has_team,
        'leadName', lead_name, 'leadTg', lead_tg, 'phone', phone, 'teamName', team_name,
        'membersRaw', members_raw, 'experience', experience, 'motivation', motivation
      ) order by submitted_at)
      from form_entries), '[]'::jsonb));
end $$;

revoke all on function public.adm_form_sync(text) from public, anon;
revoke all on function public.adm_form_entries() from public, anon;
grant execute on function public.adm_form_sync(text) to authenticated;
grant execute on function public.adm_form_entries() to authenticated;
