-- 0009: judges, project links from teams, scores, event numbers.
--
-- Judges are admin accounts with level 'judge' (like volunteers): a person signs in once, a super
-- admin promotes them in Users. A judge sees only the judging screen. is_admin() and is_staff()
-- are narrowed so a judge is neither an admin nor desk staff.
--
-- Teams send links to their project (GitHub, Google Drive, a demo) from their team page.
-- Every judge scores every team on the event's criteria (default: the four jury questions, 1-10).
-- Organizers see the scoreboard (average of the judges' totals), set places from it with the
-- existing ev_set_results (the bot announces them), and the event numbers: registered, confirmed,
-- with a pass, arrived.

-- ---------- roles ----------

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and kind = 'admin' and coalesce(level, '') not in ('volunteer', 'judge'))
$$;

-- desk staff: admins and volunteers, not judges
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and kind = 'admin' and coalesce(level, '') <> 'judge')
$$;

-- judges, and admins who may look at the judging screen
create or replace function public.is_judge() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and kind = 'admin' and coalesce(level, '') <> 'volunteer')
$$;

create or replace function public.require_judge() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_judge() then perform fail('adminOnly'); end if;
end $$;

create or replace function public.adm_set_level(uid uuid, new_level text) returns void
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  perform require_admin(true);
  if uid = auth.uid() then perform fail('ownRole'); end if;
  select data ->> 'name' into nm from profiles where id = uid and kind = 'admin';
  if nm is null then perform fail('notAdmin'); end if;
  if new_level not in ('super', 'moderator', 'volunteer', 'judge') then perform fail('notAdmin'); end if;
  update profiles set level = new_level, data = data || jsonb_build_object('level', new_level) where id = uid;
  perform audit_log('admin.role', nm, new_level);
end $$;

create or replace function public.adm_promote_id(target uuid, new_level text) returns void
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  perform require_admin(true);
  if new_level not in ('super', 'moderator', 'volunteer', 'judge') then perform fail('notAdmin'); end if;
  if target = auth.uid() then perform fail('ownRole'); end if;
  select data ->> 'name' into nm from profiles where id = target;
  if nm is null then perform fail('noSuchAccount'); end if;
  update profiles set kind = 'admin', level = new_level, status = null, onboarded = true,
    data = jsonb_build_object('name', nm, 'level', new_level, 'createdAt', data -> 'createdAt')
  where id = target;
  perform audit_log('admin.create', nm, new_level);
end $$;

-- ---------- tables ----------

-- links a team sends for judging: [{ "label": "GitHub", "url": "https://..." }, ...]
create table if not exists public.submissions (
  team_id text primary key references public.teams (id) on delete cascade,
  hackathon_id text not null references public.hackathons (id) on delete cascade,
  links jsonb not null default '[]'::jsonb,
  note text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- one row per judge per team: { "problem": 8, "tech": 7, ... }
create table if not exists public.scores (
  team_id text not null references public.teams (id) on delete cascade,
  judge_id uuid not null references public.profiles (id) on delete cascade,
  hackathon_id text not null references public.hackathons (id) on delete cascade,
  vals jsonb not null default '{}'::jsonb,
  total numeric not null default 0,
  comment text not null default '',
  at timestamptz not null default now(),
  primary key (team_id, judge_id)
);

-- read and written only through the functions below
alter table public.submissions enable row level security;
alter table public.scores enable row level security;
revoke all on public.submissions, public.scores from anon, authenticated;

-- ---------- helpers ----------

-- the event's criteria: data.criteria if set, otherwise the four jury questions, each 1-10
create or replace function public.ev_criteria(h hackathons) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(
    case when jsonb_typeof(h.data -> 'criteria') = 'array' and jsonb_array_length(h.data -> 'criteria') > 0 then h.data -> 'criteria' end,
    '[{"key":"problem","max":10},{"key":"tech","max":10},{"key":"edge","max":10},{"key":"money","max":10}]'::jsonb)
$$;

-- a team as judges and organizers see it
create or replace function public.team_card(t teams) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id,
    'name', t.data ->> 'teamName',
    'track', t.data ->> 'track',
    'people', (select count(*) from team_members m where m.team_id = t.id and m.declined_at is null),
    'arrived', (select count(*) from team_members m where m.team_id = t.id and m.declined_at is null and m.arrived_at is not null),
    'confirmed', t.confirmed_at is not null,
    'links', coalesce((select s.links from submissions s where s.team_id = t.id), '[]'::jsonb),
    'note', coalesce((select s.note from submissions s where s.team_id = t.id), ''),
    'sentAt', (select s.updated_at from submissions s where s.team_id = t.id))
$$;

-- ---------- teams: project links ----------

create or replace function public.team_submit(tid text, links jsonb, note text) returns void
language plpgsql security definer set search_path = public as $$
declare t teams; h hackathons; clean jsonb;
begin
  if auth.uid() is null then perform fail('signInFirst'); end if;
  select * into t from teams where id = tid;
  if t is null then perform fail('notFound'); end if;
  if not (t.lead_id = auth.uid() or in_team(tid) or is_admin()) then perform fail('notFound'); end if;
  select * into h from hackathons where id = t.hackathon_id;
  if h.status in ('finished', 'cancelled') or coalesce((h.data ->> 'submitClosed')::boolean, false) then perform fail('submitClosed'); end if;
  -- keep up to 5 http(s) links with a short label
  select coalesce(jsonb_agg(jsonb_build_object('label', left(coalesce(x ->> 'label', ''), 40), 'url', left(x ->> 'url', 500))), '[]'::jsonb)
    into clean
  from (select x from jsonb_array_elements(coalesce(links, '[]'::jsonb)) x
        where (x ->> 'url') ~* '^https?://[^ ]+$' limit 5) q;
  insert into submissions (team_id, hackathon_id, links, note, updated_at, updated_by)
  values (tid, t.hackathon_id, clean, left(coalesce(note, ''), 1000), now(), auth.uid())
  on conflict (team_id) do update set links = excluded.links, note = excluded.note, updated_at = now(), updated_by = auth.uid();
end $$;

create or replace function public.team_submission(tid text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t teams; s submissions;
begin
  select * into t from teams where id = tid;
  if t is null or not (t.lead_id = auth.uid() or in_team(tid) or is_judge()) then return null; end if;
  select * into s from submissions where team_id = tid;
  return jsonb_build_object('links', coalesce(s.links, '[]'::jsonb), 'note', coalesce(s.note, ''), 'sentAt', s.updated_at,
    'closed', coalesce((select (data ->> 'submitClosed')::boolean from hackathons where id = t.hackathon_id), false));
end $$;

-- ---------- judges ----------

-- events a judge can score: not drafts, not cancelled, from a week ago on
create or replace function public.judge_events() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_judge();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', h.id, 'title', h.data ->> 'title', 'city', h.data ->> 'city', 'start', h.data ->> 'start', 'teams', h.team_count)
      order by h.data ->> 'start')
    from hackathons h
    where h.status not in ('draft', 'cancelled') and coalesce(h.data ->> 'start', '') >= to_char(now() - interval '7 days', 'YYYY-MM-DD')), '[]'::jsonb);
end $$;

-- the teams to score: those with someone marked as arrived, or every team while nobody is marked yet
create or replace function public.judge_board(hid text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare h hackathons; anyone_here boolean;
begin
  perform require_judge();
  select * into h from hackathons where id = hid;
  if h is null then perform fail('eventNotFound'); end if;
  anyone_here := exists (select 1 from team_members where hackathon_id = hid and arrived_at is not null and declined_at is null);
  return jsonb_build_object(
    'title', h.data ->> 'title', 'city', h.data ->> 'city',
    'criteria', ev_criteria(h),
    'onlyArrived', anyone_here,
    'teams', coalesce((
      select jsonb_agg(team_card(t) || jsonb_build_object(
        'mine', (select jsonb_build_object('vals', s.vals, 'total', s.total, 'comment', s.comment) from scores s where s.team_id = t.id and s.judge_id = auth.uid()))
        order by t.data ->> 'teamName')
      from teams t
      where t.hackathon_id = hid
        and (not anyone_here or exists (select 1 from team_members m where m.team_id = t.id and m.arrived_at is not null and m.declined_at is null))), '[]'::jsonb));
end $$;

create or replace function public.judge_score(tid text, vals jsonb, comment text) returns void
language plpgsql security definer set search_path = public as $$
declare t teams; h hackathons; c jsonb; v numeric; clean jsonb := '{}'::jsonb; tot numeric := 0;
begin
  perform require_judge();
  select * into t from teams where id = tid;
  if t is null then perform fail('notFound'); end if;
  select * into h from hackathons where id = t.hackathon_id;
  if coalesce((h.data ->> 'judgingClosed')::boolean, false) then perform fail('judgingClosed'); end if;
  for c in select * from jsonb_array_elements(ev_criteria(h)) loop
    v := nullif(vals ->> (c ->> 'key'), '')::numeric;
    if v is null then continue; end if;
    if v < 0 or v > coalesce((c ->> 'max')::numeric, 10) then perform fail('badScore'); end if;
    clean := clean || jsonb_build_object(c ->> 'key', v);
    tot := tot + v;
  end loop;
  insert into scores (team_id, judge_id, hackathon_id, vals, total, comment, at)
  values (tid, auth.uid(), t.hackathon_id, clean, tot, left(coalesce(comment, ''), 1000), now())
  on conflict (team_id, judge_id) do update set vals = excluded.vals, total = excluded.total, comment = excluded.comment, at = now();
end $$;

-- ---------- organizers ----------

-- every team with each judge's total, the average and the rank by average
create or replace function public.ev_scoreboard(hid text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare h hackathons;
begin
  perform require_admin();
  select * into h from hackathons where id = hid;
  if h is null then perform fail('eventNotFound'); end if;
  return jsonb_build_object(
    'criteria', ev_criteria(h),
    'judges', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.data ->> 'name') order by p.data ->> 'name')
      from profiles p where p.kind = 'admin' and (p.level = 'judge' or p.id in (select judge_id from scores where hackathon_id = hid))), '[]'::jsonb),
    'teams', coalesce((
      select jsonb_agg(x order by (x ->> 'avg')::numeric desc nulls last, x ->> 'name')
      from (
        select team_card(t) || jsonb_build_object(
          'scores', coalesce((select jsonb_object_agg(s.judge_id::text, jsonb_build_object('total', s.total, 'vals', s.vals, 'comment', s.comment)) from scores s where s.team_id = t.id), '{}'::jsonb),
          'avg', (select round(avg(s.total), 2) from scores s where s.team_id = t.id),
          'judged', (select count(*) from scores s where s.team_id = t.id)) x
        from teams t where t.hackathon_id = hid) q), '[]'::jsonb));
end $$;

-- the numbers of one event, or of every event when hid is null
create or replace function public.ev_stats(hid text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', h.id, 'title', h.data ->> 'title', 'city', h.data ->> 'city', 'start', h.data ->> 'start', 'status', h.status,
      'teams', (select count(*) from teams t where t.hackathon_id = h.id),
      'people', (select count(*) from team_members m where m.hackathon_id = h.id and m.declined_at is null),
      'confirmed', (select count(*) from team_members m where m.hackathon_id = h.id and m.declined_at is null and m.confirmed_at is not null),
      'teamsConfirmed', (select count(*) from teams t where t.hackathon_id = h.id and t.confirmed_at is not null),
      'passes', (select count(*) from passes p where p.hackathon_id = h.id),
      'arrived', (select count(*) from team_members m where m.hackathon_id = h.id and m.declined_at is null and m.arrived_at is not null),
      'teamsArrived', (select count(distinct m.team_id) from team_members m where m.hackathon_id = h.id and m.declined_at is null and m.arrived_at is not null),
      'submitted', (select count(*) from submissions s where s.hackathon_id = h.id and jsonb_array_length(s.links) > 0),
      'scored', (select count(distinct s.team_id) from scores s where s.hackathon_id = h.id))
      order by h.data ->> 'start' desc)
    from hackathons h
    where h.status <> 'draft' and (hid is null or h.id = hid)
      and coalesce((h.data ->> 'demo')::boolean, false) = false), '[]'::jsonb);
end $$;

-- open or close project links and judging for an event (data.submitClosed, data.judgingClosed)
create or replace function public.ev_set_flag(hid text, flag text, val boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  if flag not in ('submitClosed', 'judgingClosed') then perform fail('notFound'); end if;
  update hackathons set data = data || jsonb_build_object(flag, val) where id = hid;
  if not found then perform fail('eventNotFound'); end if;
  perform audit_log('event.' || flag, hid, val::text);
end $$;

-- the desk lists events with their city: three rounds on one day share a title
create or replace function public.desk_events() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_staff();
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', data ->> 'title', 'city', data ->> 'city', 'start', data ->> 'start', 'status', status) order by data ->> 'start', data ->> 'city')
    from hackathons where status in ('published', 'registration_open', 'registration_closed', 'in_progress')), '[]'::jsonb);
end $$;

-- ---------- grants ----------

revoke execute on function public.is_judge(), public.require_judge(), public.ev_criteria(hackathons), public.team_card(teams),
  public.team_submit(text, jsonb, text), public.team_submission(text), public.judge_events(), public.judge_board(text),
  public.judge_score(text, jsonb, text), public.ev_scoreboard(text), public.ev_stats(text), public.ev_set_flag(text, text, boolean)
  from public, anon;
grant execute on function public.is_judge(), public.team_submit(text, jsonb, text), public.team_submission(text), public.judge_events(),
  public.judge_board(text), public.judge_score(text, jsonb, text), public.ev_scoreboard(text), public.ev_stats(text), public.ev_set_flag(text, text, boolean)
  to authenticated;
revoke execute on function public.require_judge(), public.ev_criteria(hackathons), public.team_card(teams) from authenticated;
