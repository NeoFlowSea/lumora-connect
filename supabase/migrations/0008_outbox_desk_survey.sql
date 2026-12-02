-- 1. Volunteers: staff accounts that only run the check-in desk. They are kind 'admin' with
--    level 'volunteer', but is_admin() no longer counts them, so they cannot use admin functions
--    or read private data; the desk works through the desk_* functions below (require_staff).
-- 2. Bot messages from the database: rows in bot_outbox are sent by the bot (Edge Function tg-bot,
--    action "flush"). Inserting a row pokes the bot through pg_net; anything left over is sent on
--    the next poke or health check. Kinds: addedToTeam, memberLeft, placed, resultsOut,
--    broadcast, survey. The bot renders the text in the person's language.
-- 3. Broadcast and survey for an event (admins), survey answers.
-- 4. Check-in desk: mark who came, put people from incomplete teams into a merge pool, make new
--    teams from the pool or move people into another team.

-- ---------- roles ----------

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and kind = 'admin' and coalesce(level, '') <> 'volunteer')
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and kind = 'admin')
$$;

create or replace function public.require_staff() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then perform fail('adminOnly'); end if;
end $$;

create or replace function public.adm_set_level(uid uuid, new_level text) returns void
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  perform require_admin(true);
  if uid = auth.uid() then perform fail('ownRole'); end if;
  select data ->> 'name' into nm from profiles where id = uid and kind = 'admin';
  if nm is null then perform fail('notAdmin'); end if;
  if new_level not in ('super', 'moderator', 'volunteer') then perform fail('notAdmin'); end if;
  update profiles set level = new_level, data = data || jsonb_build_object('level', new_level) where id = uid;
  perform audit_log('admin.role', nm, new_level);
end $$;

create or replace function public.adm_promote_id(target uuid, new_level text) returns void
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  perform require_admin(true);
  if new_level not in ('super', 'moderator', 'volunteer') then perform fail('notAdmin'); end if;
  if target = auth.uid() then perform fail('ownRole'); end if;
  select data ->> 'name' into nm from profiles where id = target;
  if nm is null then perform fail('noSuchAccount'); end if;
  update profiles set kind = 'admin', level = new_level, status = null, onboarded = true,
    data = jsonb_build_object('name', nm, 'level', new_level, 'createdAt', data -> 'createdAt')
  where id = target;
  perform audit_log('admin.create', nm, new_level);
end $$;

-- ---------- bot messages ----------

create extension if not exists pg_net;

create table if not exists public.app_secrets (name text primary key, value text not null);
alter table public.app_secrets enable row level security;
insert into public.app_secrets (name, value) values ('outbox', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (name) do nothing;

-- everyone who wrote to the bot: their Telegram language, so queued messages go out in it
create table if not exists public.tg_seen (
  tg_id bigint primary key,
  lang text,
  username text,
  at timestamptz not null default now()
);
alter table public.tg_seen enable row level security;

create table if not exists public.bot_outbox (
  id bigserial primary key,
  tg_id bigint not null,
  kind text not null,
  vars jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  error text
);
create index if not exists bot_outbox_unsent on public.bot_outbox (id) where sent_at is null;
alter table public.bot_outbox enable row level security;

/** wake the bot up to send what is waiting */
create or replace function public.outbox_kick() returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://ijynoxlgcpsckrepbyhw.supabase.co/functions/v1/tg-bot',
    body := '{"action":"flush"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-lumora-outbox', (select value from app_secrets where name = 'outbox')),
    timeout_milliseconds := 10000);
end $$;

create or replace function public.outbox_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform outbox_kick();
  return null;
end $$;

drop trigger if exists bot_outbox_kick on public.bot_outbox;
create trigger bot_outbox_kick after insert on public.bot_outbox for each statement execute function public.outbox_after_insert();

-- people listed in a team who already have Telegram connected: tie them now and tell them
create or replace function public.team_member_link() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.username is not null and new.user_id is null then
    select user_id, tg_id into new.user_id, new.tg_id from tg_links where username = new.username;
  end if;
  return new;
end $$;

create or replace function public.team_member_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare t teams; lead_name text;
begin
  if new.is_lead or new.tg_id is null then return null; end if;
  select * into t from teams where id = new.team_id;
  select name into lead_name from team_members where team_id = new.team_id and is_lead limit 1;
  insert into bot_outbox (tg_id, kind, vars) values (new.tg_id, 'addedToTeam', jsonb_build_object(
    'team', t.data ->> 'teamName', 'lead', coalesce(lead_name, ''),
    'title', (select data ->> 'title' from hackathons where id = new.hackathon_id), 'hid', new.hackathon_id));
  return null;
end $$;

drop trigger if exists team_member_link on public.team_members;
create trigger team_member_link before insert on public.team_members for each row execute function public.team_member_link();
drop trigger if exists team_member_added on public.team_members;
create trigger team_member_added after insert on public.team_members for each row execute function public.team_member_added();

-- results: the first time an event gets results, everyone in its teams hears about it
create or replace function public.results_announce() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb; k text; v text; award text;
begin
  if jsonb_array_length(coalesce(new.data -> 'results', '[]'::jsonb)) = 0
     or jsonb_array_length(coalesce(old.data -> 'results', '[]'::jsonb)) > 0 then
    return null;
  end if;
  -- placed teams: their award
  for r in select * from jsonb_array_elements(new.data -> 'results') loop
    k := split_part(r ->> 'key', ':', 1); v := split_part(r ->> 'key', ':', 2);
    award := case
      when k = 'place' then coalesce((select p ->> 'title' from jsonb_array_elements(new.data -> 'places') p where p ->> 'place' = v), v || ' place')
      when k = 'nom' then v else 'Finalist' end;
    insert into bot_outbox (tg_id, kind, vars)
    select distinct m.tg_id, 'placed', jsonb_build_object('title', new.data ->> 'title', 'team', t.data ->> 'teamName', 'award', award, 'hid', new.id)
    from team_members m join teams t on t.id = m.team_id
    where t.id = r ->> 'teamId' and m.tg_id is not null and m.declined_at is null;
  end loop;
  -- everyone else: results are out
  insert into bot_outbox (tg_id, kind, vars)
  select distinct m.tg_id, 'resultsOut', jsonb_build_object('title', new.data ->> 'title', 'hid', new.id)
  from team_members m
  where m.hackathon_id = new.id and m.tg_id is not null and m.declined_at is null
    and m.team_id not in (select x ->> 'teamId' from jsonb_array_elements(new.data -> 'results') x);
  return null;
end $$;

drop trigger if exists results_announce on public.hackathons;
create trigger results_announce after update on public.hackathons for each row execute function public.results_announce();

-- leaving a team now also tells the lead in Telegram (0006 + one insert)
create or replace function public.team_member_decline(mid text) returns void
language plpgsql security definer set search_path = public as $$
declare m team_members; t teams; h hackathons; n int; shown jsonb; lead_tg bigint;
begin
  select * into m from team_members where id = mid;
  if m is null or m.is_lead or m.declined_at is not null
     or not (m.user_id = auth.uid() or m.username = any (my_tg_usernames())) then
    perform fail('notFound');
  end if;
  update team_members set declined_at = now(), user_id = null where id = mid;

  select * into t from teams where id = m.team_id;
  select * into h from hackathons where id = t.hackathon_id;
  select coalesce(jsonb_agg(case when x.username is null then x.name when x.name = '' then '@' || x.username else x.name || ' (@' || x.username || ')' end order by x.is_lead desc, x.created_at), '[]'::jsonb)
    into shown from team_members x where x.team_id = t.id and x.declined_at is null;
  select count(*) into n from team_members where team_id = t.id and declined_at is null and confirmed_at is not null;
  update teams set data = data || jsonb_build_object('members', shown),
    confirmed_at = case when n < greatest(coalesce((h.data ->> 'teamMin')::int, 1), 1) then null else confirmed_at end
  where id = t.id;

  perform notify(t.lead_id, 'event', 'n.memberDeclinedTitle', jsonb_build_object('team', t.data ->> 'teamName'),
    'n.memberDeclinedBody', jsonb_build_object('who', coalesce('@' || m.username, m.name)), '#/app/hackathons/' || t.hackathon_id);
  select tg_id into lead_tg from team_members where team_id = t.id and is_lead and tg_id is not null limit 1;
  if lead_tg is not null then
    insert into bot_outbox (tg_id, kind, vars) values (lead_tg, 'memberLeft', jsonb_build_object('team', t.data ->> 'teamName', 'who', coalesce('@' || m.username, m.name), 'hid', t.hackathon_id));
  end if;
end $$;

-- ---------- broadcast and survey ----------

/** admin: a message from the bot to people of an event; audience all | confirmed | leads | arrived */
create or replace function public.ev_broadcast(hid text, audience text, msg text) returns int
language plpgsql security definer set search_path = public as $$
declare h hackathons; n int;
begin
  perform require_admin();
  select * into h from hackathons where id = hid;
  if h is null then perform fail('eventNotFound'); end if;
  if trim(coalesce(msg, '')) = '' then perform fail('noMessage'); end if;
  insert into bot_outbox (tg_id, kind, vars)
  select distinct m.tg_id, 'broadcast', jsonb_build_object('title', h.data ->> 'title', 'text', left(trim(msg), 3500), 'hid', hid)
  from team_members m
  where m.hackathon_id = hid and m.tg_id is not null and m.declined_at is null
    and (audience = 'all'
      or (audience = 'confirmed' and m.confirmed_at is not null)
      or (audience = 'leads' and m.is_lead)
      or (audience = 'arrived' and m.arrived_at is not null));
  get diagnostics n = row_count;
  perform audit_log('event.broadcast', h.data ->> 'title', audience || ': ' || n);
  return n;
end $$;

create table if not exists public.survey_answers (
  hackathon_id text not null,
  tg_id bigint not null,
  q int not null,
  value text not null,
  at timestamptz not null default now(),
  primary key (hackathon_id, tg_id, q)
);
alter table public.survey_answers enable row level security;

/** admin: the bot asks people who came (or, if nobody was checked in, everyone confirmed) 3 questions */
create or replace function public.ev_survey(hid text) returns int
language plpgsql security definer set search_path = public as $$
declare h hackathons; n int; came boolean;
begin
  perform require_admin();
  select * into h from hackathons where id = hid;
  if h is null then perform fail('eventNotFound'); end if;
  came := exists (select 1 from team_members where hackathon_id = hid and arrived_at is not null);
  insert into bot_outbox (tg_id, kind, vars)
  select distinct m.tg_id, 'survey', jsonb_build_object('title', h.data ->> 'title', 'hid', hid)
  from team_members m
  where m.hackathon_id = hid and m.tg_id is not null and m.declined_at is null
    and (case when came then m.arrived_at is not null else m.confirmed_at is not null end)
    and not exists (select 1 from survey_answers a where a.hackathon_id = hid and a.tg_id = m.tg_id);
  get diagnostics n = row_count;
  update hackathons set data = data || jsonb_build_object('surveySentAt', now()) where id = hid;
  perform audit_log('event.survey', h.data ->> 'title', n || ' asked');
  return n;
end $$;

create or replace function public.survey_summary(hid text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return jsonb_build_object(
    'people', (select count(distinct tg_id) from survey_answers where hackathon_id = hid),
    'q1', (select jsonb_build_object('avg', round(avg(value::numeric), 1), 'n', count(*)) from survey_answers where hackathon_id = hid and q = 1),
    'q2', (select jsonb_build_object('avg', round(avg(value::numeric), 1), 'n', count(*)) from survey_answers where hackathon_id = hid and q = 2),
    'q3', (select coalesce(jsonb_object_agg(value, c), '{}'::jsonb) from (select value, count(*) c from survey_answers where hackathon_id = hid and q = 3 group by value) s));
end $$;

-- ---------- check-in desk ----------

alter table public.team_members add column if not exists arrived_at timestamptz, add column if not exists pooled_at timestamptz;
alter table public.teams alter column lead_id drop not null;

create or replace function public.team_json(tid text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'name', t.data ->> 'teamName', 'track', t.data ->> 'track', 'confirmedAt', t.confirmed_at,
    'mergeOk', t.merge_ok, 'madeAtDesk', coalesce((t.data ->> 'madeAtDesk')::boolean, false),
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'name', m.name, 'username', m.username, 'isLead', m.is_lead,
        'confirmedAt', m.confirmed_at, 'arrivedAt', m.arrived_at, 'pooledAt', m.pooled_at)
      order by m.is_lead desc, m.created_at) from team_members m where m.team_id = t.id and m.declined_at is null), '[]'::jsonb))
  from teams t where t.id = tid;
$$;

/** desk: teams of an event by team name, member name or @username (all teams when the query is empty) */
create or replace function public.desk_search(hid text, q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s text := lower(trim(coalesce(q, ''))); u text := ltrim(lower(trim(coalesce(q, ''))), '@');
begin
  perform require_staff();
  return coalesce((
    select jsonb_agg(team_json(x.id) order by x.nm)
    from (
      select t.id, lower(t.data ->> 'teamName') nm from teams t
      where t.hackathon_id = hid and (s = ''
        or lower(t.data ->> 'teamName') like '%' || s || '%'
        or exists (select 1 from team_members m where m.team_id = t.id and m.declined_at is null
                   and (lower(m.name) like '%' || s || '%' or m.username like '%' || u || '%')))
      limit 200) x), '[]'::jsonb);
end $$;

create or replace function public.desk_events() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_staff();
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', data ->> 'title', 'start', data ->> 'start', 'status', status) order by data ->> 'start')
    from hackathons where status in ('published', 'registration_open', 'registration_closed', 'in_progress')), '[]'::jsonb);
end $$;

create or replace function public.desk_arrive(ids text[], here boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_staff();
  update team_members set arrived_at = case when here then coalesce(arrived_at, now()) end where id = any (ids) and declined_at is null;
end $$;

create or replace function public.desk_pool(ids text[], pooled boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_staff();
  update team_members set pooled_at = case when pooled then coalesce(pooled_at, now()) end where id = any (ids) and declined_at is null;
end $$;

/** desk: everyone in the merge pool of an event, with the team they came from */
create or replace function public.desk_pool_list(hid text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_staff();
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'username', m.username,
      'arrivedAt', m.arrived_at, 'teamId', t.id, 'teamName', t.data ->> 'teamName') order by m.pooled_at)
    from team_members m join teams t on t.id = m.team_id
    where m.hackathon_id = hid and m.pooled_at is not null and m.declined_at is null), '[]'::jsonb);
end $$;

/** after people move: refresh the shown member list, drop an empty team, recount the event */
create or replace function public.team_refresh(tid text) returns void
language plpgsql security definer set search_path = public as $$
declare hid text; n int; shown jsonb;
begin
  select hackathon_id into hid from teams where id = tid;
  if hid is null then return; end if;
  select count(*), coalesce(jsonb_agg(case when x.username is null then x.name when x.name = '' then '@' || x.username else x.name || ' (@' || x.username || ')' end order by x.is_lead desc, x.created_at), '[]'::jsonb)
    into n, shown from team_members x where x.team_id = tid and x.declined_at is null;
  if n = 0 then
    delete from teams where id = tid;
  else
    update teams set data = data || jsonb_build_object('members', shown) where id = tid;
  end if;
  update hackathons set team_count = (select count(*) from teams where hackathon_id = hid) where id = hid;
end $$;

/** desk: a new team from people in the pool (or anyone at the event) */
create or replace function public.desk_make_team(hid text, ids text[], team_name text) returns text
language plpgsql security definer set search_path = public as $$
declare tid text := new_id('tm'); lead uuid; olds text[]; o text;
begin
  perform require_staff();
  if trim(coalesce(team_name, '')) = '' then perform fail('noTeamName'); end if;
  if coalesce(array_length(ids, 1), 0) = 0 then perform fail('noPeople'); end if;
  select array_agg(distinct team_id) into olds from team_members where id = any (ids) and hackathon_id = hid;
  select user_id into lead from team_members where id = any (ids) and hackathon_id = hid and user_id is not null order by created_at limit 1;
  insert into teams (id, hackathon_id, lead_id, confirm_code, confirmed_at, data)
  values (tid, hid, lead, replace(gen_random_uuid()::text, '-', ''), now(), jsonb_build_object(
    'id', tid, 'hackathonId', hid, 'leadId', lead, 'teamName', trim(team_name), 'track', '', 'members', '[]'::jsonb,
    'contact', '', 'github', '', 'portfolio', '', 'motivation', '', 'phone', '', 'createdAt', now(), 'madeAtDesk', true));
  update team_members set team_id = tid, pooled_at = null, is_lead = (lead is not null and user_id = lead)
  where id = any (ids) and hackathon_id = hid;
  perform team_refresh(tid);
  foreach o in array coalesce(olds, '{}') loop perform team_refresh(o); end loop;
  perform audit_log('desk.team', trim(team_name), array_length(ids, 1) || ' people');
  return tid;
end $$;

/** desk: move people into an existing team */
create or replace function public.desk_move(ids text[], tid text) returns void
language plpgsql security definer set search_path = public as $$
declare hid text; olds text[]; o text;
begin
  perform require_staff();
  select hackathon_id into hid from teams where id = tid;
  if hid is null then perform fail('notFound'); end if;
  select array_agg(distinct team_id) into olds from team_members where id = any (ids) and hackathon_id = hid and team_id <> tid;
  update team_members set team_id = tid, pooled_at = null, is_lead = false where id = any (ids) and hackathon_id = hid;
  perform team_refresh(tid);
  foreach o in array coalesce(olds, '{}') loop perform team_refresh(o); end loop;
end $$;

-- passes: the desk can read and check them in; a check-in also marks the person as arrived
create or replace function public.pass_lookup(c text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p passes; h hackathons; team text; acc text;
begin
  perform require_staff();
  select * into p from passes where code = upper(trim(c));
  if p is null then perform fail('passNotFound'); end if;
  select * into h from hackathons where id = p.hackathon_id;
  select t.data ->> 'teamName' into team from team_members m join teams t on t.id = m.team_id
    where m.declined_at is null and (m.tg_id = p.tg_id or (p.username is not null and m.username = p.username))
      and (p.hackathon_id is null or m.hackathon_id = p.hackathon_id)
    limit 1;
  select pr.data ->> 'name' into acc from tg_links l join profiles pr on pr.id = l.user_id where l.tg_id = p.tg_id;
  return jsonb_build_object(
    'code', p.code, 'name', coalesce(nullif(acc, ''), p.name), 'username', p.username,
    'event', h.data ->> 'title', 'eventId', p.hackathon_id, 'team', team,
    'issuedAt', p.issued_at, 'checkedInAt', p.checked_in_at);
end $$;

create or replace function public.pass_checkin(c text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p passes;
begin
  perform require_staff();
  update passes set checked_in_at = now(), checked_in_by = auth.uid() where code = upper(trim(c)) and checked_in_at is null;
  select * into p from passes where code = upper(trim(c));
  if p is not null then
    update team_members set arrived_at = coalesce(arrived_at, now())
    where tg_id = p.tg_id and declined_at is null and (p.hackathon_id is null or hackathon_id = p.hackathon_id);
  end if;
  return pass_lookup(c);
end $$;

create or replace function public.passes_list() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform require_staff();
  return coalesce((
    select jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name, 'username', p.username, 'event', h.data ->> 'title',
      'issuedAt', p.issued_at, 'checkedInAt', p.checked_in_at, 'reason', p.reason) order by p.issued_at desc)
    from passes p left join hackathons h on h.id = p.hackathon_id), '[]'::jsonb);
end $$;

-- ---------- system status for admins ----------

create or replace function public.adm_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return jsonb_build_object(
    'users', (select count(*) from profiles where kind <> 'admin'),
    'telegram', (select count(*) from tg_links),
    'teams', (select count(*) from teams),
    'passes', (select count(*) from passes),
    'outboxWaiting', (select count(*) from bot_outbox where sent_at is null),
    'outboxFailed', (select count(*) from bot_outbox where error is not null and created_at > now() - interval '1 day'),
    'lastSent', (select max(sent_at) from bot_outbox),
    'checkedAt', now());
end $$;

-- ---------- grants ----------

revoke execute on function public.outbox_kick(), public.outbox_after_insert(), public.team_member_link(), public.team_member_added(),
  public.results_announce(), public.team_refresh(text), public.team_json(text) from public, anon, authenticated;
revoke execute on function public.is_staff(), public.require_staff(), public.ev_broadcast(text, text, text), public.ev_survey(text),
  public.survey_summary(text), public.desk_search(text, text), public.desk_events(), public.desk_arrive(text[], boolean),
  public.desk_pool(text[], boolean), public.desk_pool_list(text), public.desk_make_team(text, text[], text), public.desk_move(text[], text),
  public.adm_status() from public, anon;
grant execute on function public.is_staff(), public.ev_broadcast(text, text, text), public.ev_survey(text),
  public.survey_summary(text), public.desk_search(text, text), public.desk_events(), public.desk_arrive(text[], boolean),
  public.desk_pool(text[], boolean), public.desk_pool_list(text), public.desk_make_team(text, text[], text), public.desk_move(text[], text),
  public.adm_status() to authenticated;
