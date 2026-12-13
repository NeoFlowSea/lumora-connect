-- 0032: projects sent through the link (0031) reach the judges (owner, 13 Dec 2026).
--
-- - Sending is open only for events where an admin opened it (data.projectsOpen, switch on the
--   admin Projects page); this change opens it for the Tashkent round of 13 Dec only.
-- - The team name is what the lead types; it is not matched against the platform, form or desk
--   lists (not every team is there). Judges score teams (scores.team_id), so every sent project
--   gets a team of its own (data.fromSubmit, data.projectId, no lead account). Its one member row
--   carries only the lead's name (no account, no Telegram), so it never touches the lead's own
--   registration, passes or bot messages; it is there because team_refresh removes empty teams.
--   Renaming the project renames that team. These teams are not counted as registrations.
-- - team_card gives judges and organizers the project (description, project link, presentation).
-- - judge_board: once an event has sent projects, judges see the teams with a project (or with
--   links sent from the team page); otherwise as before (arrived teams, or all while nobody is marked).
-- Changes: one new column, new functions proj_team and adm_projects_open; proj_open, proj_submit,
-- adm_projects, ev_set_flag, team_card, judge_board and team_refresh are replaced.

alter table public.project_uploads add column if not exists team_id text references public.teams (id) on delete set null;
create index if not exists project_uploads_team on public.project_uploads (team_id);

-- open only where an admin opened it, and not after the organizers closed submissions
create or replace function public.proj_open(h hackathons) returns boolean
language sql stable set search_path = public as $$
  select h.status not in ('draft', 'cancelled')
    and coalesce((h.data ->> 'projectsOpen')::boolean, false)
    and not coalesce((h.data ->> 'submitClosed')::boolean, false)
$$;

create or replace function public.ev_set_flag(hid text, flag text, val boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  if flag not in ('submitClosed', 'judgingClosed', 'projectsOpen') then perform fail('notFound'); end if;
  update hackathons set data = data || jsonb_build_object(flag, val) where id = hid;
  if not found then perform fail('eventNotFound'); end if;
  perform audit_log('event.' || flag, hid, val::text);
end $$;

-- is sending open for this event (for the admin Projects page)
create or replace function public.adm_projects_open(hid text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_judge();
  return coalesce((select proj_open(h) from hackathons h where h.id = hid), false);
end $$;

-- registrations leave out teams made from the form (0030) and for sent projects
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
  update hackathons set team_count = (select count(*) from teams where hackathon_id = hid
    and not coalesce((data ->> 'fromForm')::boolean, false) and not coalesce((data ->> 'fromSubmit')::boolean, false)) where id = hid;
end $$;

-- the project's own team: renamed with the project, or made the first time
create or replace function public.proj_team(p project_uploads) returns text
language plpgsql security definer set search_path = public as $$
declare tid text;
begin
  select t.id into tid from teams t
  where t.id = p.team_id and coalesce((t.data ->> 'fromSubmit')::boolean, false) and t.data ->> 'projectId' = p.id::text;
  if tid is not null then
    update teams set data = data || jsonb_build_object('teamName', p.team_name) where id = tid;
    return tid;
  end if;
  tid := new_id('tm');
  insert into teams (id, hackathon_id, lead_id, confirm_code, data)
  values (tid, p.hackathon_id, null, replace(gen_random_uuid()::text, '-', ''), jsonb_build_object(
    'id', tid, 'hackathonId', p.hackathon_id, 'leadId', null, 'teamName', p.team_name, 'track', '', 'members', '[]'::jsonb,
    'contact', '', 'github', '', 'portfolio', '', 'motivation', '', 'phone', '', 'createdAt', now(),
    'fromSubmit', true, 'projectId', p.id));
  insert into team_members (team_id, hackathon_id, name, username, is_lead, user_id)
  values (tid, p.hackathon_id, coalesce(nullif((select data ->> 'name' from profiles where id = p.user_id), ''), '-'), null, true, null);
  perform team_refresh(tid);
  return tid;
end $$;

create or replace function public.proj_submit(hid text, tname text, descr text, purl text,
  surl text, spath text, sname text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare h hackathons; tn text := left(btrim(coalesce(tname, '')), 80); pu text := btrim(coalesce(purl, ''));
  su text := btrim(coalesce(surl, '')); sp text := btrim(coalesce(spath, '')); p project_uploads;
begin
  if auth.uid() is null or not exists (select 1 from profiles where id = auth.uid()) then perform fail('signInFirst'); end if;
  select * into h from hackathons where id = hid;
  if h.id is null then perform fail('eventNotFound'); end if;
  if not proj_open(h) then perform fail('submitClosed'); end if;
  if tn = '' then perform fail('noTeamName'); end if;
  if pu !~* '^https?://[^ ]+$' then perform fail('badProjectLink'); end if;
  if su <> '' and su !~* '^https?://[^ ]+$' then perform fail('badSlidesLink'); end if;
  -- a file must sit in the sender's own folder
  if sp <> '' and sp not like auth.uid()::text || '/%' then perform fail('badSlidesLink'); end if;
  insert into project_uploads (hackathon_id, user_id, team_name, description, project_url, slides_url, slides_path, slides_name)
  values (hid, auth.uid(), tn, left(btrim(coalesce(descr, '')), 2000), left(pu, 500), left(su, 500), left(sp, 300),
          case when sp = '' then '' else left(coalesce(sname, ''), 200) end)
  on conflict (hackathon_id, user_id) do update set
    team_name = excluded.team_name, description = excluded.description, project_url = excluded.project_url,
    slides_url = excluded.slides_url, slides_path = excluded.slides_path, slides_name = excluded.slides_name, updated_at = now()
  returning * into p;
  update project_uploads set team_id = proj_team(p) where id = p.id returning * into p;
  return proj_json(p);
end $$;

-- projects of an event for admins and judges; sameName = projects sent under the same team name
create or replace function public.adm_projects(hid text) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform require_judge();
  return coalesce((
    select jsonb_agg(proj_json(p) || jsonb_build_object(
        'teamId', p.team_id,
        'by', coalesce(pr.data ->> 'name', ''),
        'tg', l.username,
        'email', case when u.email like '%@telegram.invalid' then null else u.email end,
        'sameName', (select count(*) from project_uploads q where q.hackathon_id = p.hackathon_id and lower(q.team_name) = lower(p.team_name)))
      order by lower(p.team_name), p.updated_at)
    from project_uploads p
    join profiles pr on pr.id = p.user_id
    left join auth.users u on u.id = p.user_id
    left join tg_links l on l.user_id = p.user_id
    where p.hackathon_id = hid), '[]'::jsonb);
end $$;

-- a team as judges and organizers see it, now with the project sent through the link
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
    'sentAt', (select s.updated_at from submissions s where s.team_id = t.id),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object(
          'description', p.description, 'projectUrl', p.project_url, 'slidesUrl', p.slides_url,
          'slidesPath', p.slides_path, 'slidesName', p.slides_name, 'by', coalesce(pr.data ->> 'name', ''), 'updatedAt', p.updated_at)
        order by p.updated_at desc)
      from project_uploads p join profiles pr on pr.id = p.user_id
      where p.team_id = t.id), '[]'::jsonb))
$$;

-- the teams to score: with sent projects, the teams that have one (or links from the team page);
-- otherwise those with someone marked as arrived, or every team while nobody is marked yet
create or replace function public.judge_board(hid text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare h hackathons; anyone_here boolean; with_projects boolean;
begin
  perform require_judge();
  select * into h from hackathons where id = hid;
  if h is null then perform fail('eventNotFound'); end if;
  with_projects := exists (select 1 from project_uploads where hackathon_id = hid and team_id is not null);
  anyone_here := exists (select 1 from team_members where hackathon_id = hid and arrived_at is not null and declined_at is null);
  return jsonb_build_object(
    'title', h.data ->> 'title', 'city', h.data ->> 'city',
    'criteria', ev_criteria(h),
    'onlyArrived', anyone_here and not with_projects,
    'onlyProjects', with_projects,
    'teams', coalesce((
      select jsonb_agg(team_card(t) || jsonb_build_object(
        'mine', (select jsonb_build_object('vals', s.vals, 'total', s.total, 'comment', s.comment) from scores s where s.team_id = t.id and s.judge_id = auth.uid()))
        order by lower(t.data ->> 'teamName'))
      from teams t
      where t.hackathon_id = hid
        and case when with_projects then
              exists (select 1 from project_uploads pu where pu.team_id = t.id)
              or exists (select 1 from submissions s where s.team_id = t.id and jsonb_array_length(s.links) > 0)
            else not anyone_here
              or exists (select 1 from team_members m where m.team_id = t.id and m.arrived_at is not null and m.declined_at is null)
            end), '[]'::jsonb));
end $$;

revoke execute on function public.proj_team(project_uploads) from public, anon, authenticated;
revoke execute on function public.adm_projects_open(text) from public, anon;
grant execute on function public.adm_projects_open(text) to authenticated;

-- sending opens for the Tashkent round of 13 Dec 2026 (owner)
update hackathons set data = data || '{"projectsOpen": true}'::jsonb where id = 'r-tashkent-2026-12';

-- projects sent before this change get their team now
do $$
declare p project_uploads;
begin
  for p in select * from project_uploads where team_id is null loop
    update project_uploads set team_id = proj_team(p) where id = p.id;
  end loop;
end $$;
