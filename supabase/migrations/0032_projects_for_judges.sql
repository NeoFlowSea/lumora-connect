-- 0032: projects sent through the link (0031) reach the judges (owner, 13 Dec 2026).
--
-- Judges score teams (scores.team_id), so every sent project is tied to a team of its event:
-- - a team of the event with the same name (platform, Google Form or desk team) is used as it is;
-- - otherwise a team is made for the project (data.fromSubmit, data.projectId, no lead account,
--   like the form teams of 0030) with the team lead as its one member.
-- When the lead renames the project, the team made for it is renamed too; if the new name belongs
-- to another team, the project moves there and the team made for it is removed when nobody scored it.
-- team_card gives judges and organizers the projects of a team (description, project link,
-- presentation); judge_board also shows teams that sent a project, even if nobody marked them at
-- the entrance. Teams made for projects are not counted as registrations (team_refresh).
-- Changes: one new column, new function proj_team; proj_submit, adm_projects, team_card,
-- judge_board and team_refresh are replaced with the same behaviour plus the above.

alter table public.project_uploads add column if not exists team_id text references public.teams (id) on delete set null;
create index if not exists project_uploads_team on public.project_uploads (team_id);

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

-- the team a project belongs to: found by name, or the one made for it, or a new one
create or replace function public.proj_team(p project_uploads) returns text
language plpgsql security definer set search_path = public as $$
declare tid text; own teams; u text;
begin
  select t.id into tid from teams t
  where t.hackathon_id = p.hackathon_id and lower(btrim(t.data ->> 'teamName')) = lower(p.team_name)
  order by coalesce((t.data ->> 'fromSubmit')::boolean, false), t.created_at limit 1;
  if tid is not null then return tid; end if;
  -- the team made for this project before: it follows the new name
  if p.team_id is not null then
    select * into own from teams where id = p.team_id;
    if own.id is not null and coalesce((own.data ->> 'fromSubmit')::boolean, false) and own.data ->> 'projectId' = p.id::text then
      update teams set data = data || jsonb_build_object('teamName', p.team_name) where id = own.id;
      return own.id;
    end if;
  end if;
  tid := new_id('tm');
  insert into teams (id, hackathon_id, lead_id, confirm_code, data)
  values (tid, p.hackathon_id, null, replace(gen_random_uuid()::text, '-', ''), jsonb_build_object(
    'id', tid, 'hackathonId', p.hackathon_id, 'leadId', null, 'teamName', p.team_name, 'track', '', 'members', '[]'::jsonb,
    'contact', '', 'github', '', 'portfolio', '', 'motivation', '', 'phone', '', 'createdAt', now(),
    'fromSubmit', true, 'projectId', p.id));
  -- the lead is the team's one member; the Telegram username only if nobody in the event has it
  select l.username into u from tg_links l where l.user_id = p.user_id;
  if u is not null and exists (select 1 from team_members m where m.hackathon_id = p.hackathon_id and m.username = u and m.declined_at is null) then
    u := null;
  end if;
  insert into team_members (team_id, hackathon_id, name, username, is_lead, user_id)
  values (tid, p.hackathon_id, coalesce((select data ->> 'name' from profiles where id = p.user_id), ''), u, true, p.user_id);
  perform team_refresh(tid);
  if u is not null then
    update teams set data = data || jsonb_build_object('contact', '@' || u) where id = tid;
  end if;
  return tid;
end $$;

create or replace function public.proj_submit(hid text, tname text, descr text, purl text,
  surl text, spath text, sname text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare h hackathons; tn text := left(btrim(coalesce(tname, '')), 80); pu text := btrim(coalesce(purl, ''));
  su text := btrim(coalesce(surl, '')); sp text := btrim(coalesce(spath, '')); p project_uploads; old_team text; tid text;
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
  select team_id into old_team from project_uploads where hackathon_id = hid and user_id = auth.uid();
  insert into project_uploads (hackathon_id, user_id, team_name, description, project_url, slides_url, slides_path, slides_name)
  values (hid, auth.uid(), tn, left(btrim(coalesce(descr, '')), 2000), left(pu, 500), left(su, 500), left(sp, 300),
          case when sp = '' then '' else left(coalesce(sname, ''), 200) end)
  on conflict (hackathon_id, user_id) do update set
    team_name = excluded.team_name, description = excluded.description, project_url = excluded.project_url,
    slides_url = excluded.slides_url, slides_path = excluded.slides_path, slides_name = excluded.slides_name, updated_at = now()
  returning * into p;
  tid := proj_team(p);
  update project_uploads set team_id = tid where id = p.id returning * into p;
  -- the project moved to another team: the team made for it goes, unless a judge already scored it
  if old_team is not null and old_team <> tid then
    delete from teams t where t.id = old_team and coalesce((t.data ->> 'fromSubmit')::boolean, false)
      and t.data ->> 'projectId' = p.id::text
      and not exists (select 1 from scores s where s.team_id = t.id)
      and not exists (select 1 from project_uploads q where q.team_id = t.id);
    perform team_refresh(tid);
  end if;
  return proj_json(p);
end $$;

-- "on the desk list" means a team that existed apart from the project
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
        'atDesk', exists (select 1 from teams t where t.hackathon_id = p.hackathon_id
                            and lower(btrim(t.data ->> 'teamName')) = lower(p.team_name)
                            and not coalesce((t.data ->> 'fromSubmit')::boolean, false)),
        'arrived', exists (select 1 from teams t join team_members m on m.team_id = t.id
                            where t.hackathon_id = p.hackathon_id and lower(btrim(t.data ->> 'teamName')) = lower(p.team_name)
                              and m.arrived_at is not null and m.declined_at is null),
        'sameName', (select count(*) from project_uploads q where q.hackathon_id = p.hackathon_id and lower(q.team_name) = lower(p.team_name)))
      order by lower(p.team_name), p.updated_at)
    from project_uploads p
    join profiles pr on pr.id = p.user_id
    left join auth.users u on u.id = p.user_id
    left join tg_links l on l.user_id = p.user_id
    where p.hackathon_id = hid), '[]'::jsonb);
end $$;

-- a team as judges and organizers see it, now with the projects sent through the link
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

-- the teams to score: those with someone marked as arrived or with a sent project,
-- or every team while nobody is marked yet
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
        and (not anyone_here
          or exists (select 1 from team_members m where m.team_id = t.id and m.arrived_at is not null and m.declined_at is null)
          or exists (select 1 from project_uploads pu where pu.team_id = t.id))), '[]'::jsonb));
end $$;

revoke execute on function public.proj_team(project_uploads) from public, anon, authenticated;

-- projects sent before this change get their team now
do $$
declare p project_uploads;
begin
  for p in select * from project_uploads where team_id is null loop
    update project_uploads set team_id = proj_team(p) where id = p.id;
  end loop;
end $$;
