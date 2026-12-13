-- 0034: judging criteria and the order of teams for judges (owner, 13 Dec 2026).
--
-- - The default criteria are the usual hackathon ones instead of the four questions: idea and
--   novelty, technical execution, design and ease of use, impact and business potential,
--   presentation and defence, 1-10 each. An event with its own data.criteria keeps them.
--   (No scores existed for the December rounds when this was made.)
-- - data.teamOrder of an event: team names in the organizers' order (the published list of
--   selected teams). One entry may hold spellings split by "|" ("302.0|302"). Names are compared
--   without case, spaces and punctuation. The judges' screen and the admin Projects page follow
--   this order; teams not in it come after, by name. Admins edit it on the Projects page.
-- - Projects carry createdAt for the judges, so a team that sent twice shows which is newest.
-- Changes: new functions norm_name, team_rank, adm_team_order, adm_set_team_order;
-- ev_criteria, team_card, judge_board and adm_projects are replaced.

-- a team name for comparing: lower case, letters and digits only
create or replace function public.norm_name(x text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(lower(coalesce(x, '')), '[^[:alnum:]]+', '', 'g')
$$;

-- the place of a team name in the event's order (1, 2, ...); 100000 when it is not there
create or replace function public.team_rank(h hackathons, name text) returns int
language sql stable set search_path = public as $$
  select coalesce((
    select min(o.n)::int
    from jsonb_array_elements_text(case when jsonb_typeof(h.data -> 'teamOrder') = 'array' then h.data -> 'teamOrder' else '[]'::jsonb end)
         with ordinality as o(v, n),
         unnest(string_to_array(o.v, '|')) as alias
    where norm_name(alias) <> '' and norm_name(alias) = norm_name(name)), 100000)
$$;

create or replace function public.ev_criteria(h hackathons) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(
    case when jsonb_typeof(h.data -> 'criteria') = 'array' and jsonb_array_length(h.data -> 'criteria') > 0 then h.data -> 'criteria' end,
    '[{"key":"idea","max":10},{"key":"execution","max":10},{"key":"design","max":10},{"key":"impact","max":10},{"key":"pitch","max":10}]'::jsonb)
$$;

create or replace function public.adm_team_order(hid text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_judge();
  return coalesce((select case when jsonb_typeof(h.data -> 'teamOrder') = 'array' then h.data -> 'teamOrder' end from hackathons h where h.id = hid), '[]'::jsonb);
end $$;

create or replace function public.adm_set_team_order(hid text, names jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare clean jsonb;
begin
  perform require_admin();
  if jsonb_typeof(names) <> 'array' then perform fail('notFound'); end if;
  select coalesce(jsonb_agg(left(btrim(v), 200) order by n), '[]'::jsonb) into clean
  from jsonb_array_elements_text(names) with ordinality as x(v, n)
  where btrim(v) <> '' and n <= 300;
  update hackathons set data = data || jsonb_build_object('teamOrder', clean) where id = hid;
  if not found then perform fail('eventNotFound'); end if;
  perform audit_log('event.teamOrder', hid, jsonb_array_length(clean)::text);
  return clean;
end $$;

-- a team as judges and organizers see it, with the project sent through the link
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
          'slidesPath', p.slides_path, 'slidesName', p.slides_name, 'by', coalesce(pr.data ->> 'name', ''),
          'createdAt', p.created_at, 'updatedAt', p.updated_at)
        order by p.updated_at desc)
      from project_uploads p join profiles pr on pr.id = p.user_id
      where p.team_id = t.id), '[]'::jsonb))
$$;

-- the teams to score, in the organizers' order (newest project first among teams of one name)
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
        order by team_rank(h, t.data ->> 'teamName'), norm_name(t.data ->> 'teamName'),
                 (select max(p.created_at) from project_uploads p where p.team_id = t.id) desc nulls last)
      from teams t
      where t.hackathon_id = hid
        and case when with_projects then
              exists (select 1 from project_uploads pu where pu.team_id = t.id)
              or exists (select 1 from submissions s where s.team_id = t.id and jsonb_array_length(s.links) > 0)
            else not anyone_here
              or exists (select 1 from team_members m where m.team_id = t.id and m.arrived_at is not null and m.declined_at is null)
            end), '[]'::jsonb));
end $$;

-- projects of an event in the organizers' order; sameName = projects sent under the same team name
create or replace function public.adm_projects(hid text) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare h hackathons;
begin
  perform require_judge();
  select * into h from hackathons where id = hid;
  return coalesce((
    select jsonb_agg(proj_json(p) || jsonb_build_object(
        'teamId', p.team_id,
        'by', coalesce(pr.data ->> 'name', ''),
        'tg', l.username,
        'email', case when u.email like '%@telegram.invalid' then null else u.email end,
        'sameName', (select count(*) from project_uploads q where q.hackathon_id = p.hackathon_id and norm_name(q.team_name) = norm_name(p.team_name)))
      order by team_rank(h, p.team_name), norm_name(p.team_name), p.created_at desc)
    from project_uploads p
    join profiles pr on pr.id = p.user_id
    left join auth.users u on u.id = p.user_id
    left join tg_links l on l.user_id = p.user_id
    where p.hackathon_id = hid), '[]'::jsonb);
end $$;

revoke execute on function public.adm_team_order(text), public.adm_set_team_order(text, jsonb) from public, anon;
grant execute on function public.adm_team_order(text), public.adm_set_team_order(text, jsonb) to authenticated;

-- the published list of the 28 selected Tashkent teams, 13 Dec 2026 (owner); second spellings
-- are the ones team leads typed
update hackathons set data = data || jsonb_build_object('teamOrder', '["TechStars", "1coin", "SmartFem AI", "Clawd", "Go1", "Ulugbek Squad", "Claude''s Plan", "Furious Five", "MegaForce", "Quintet", "INNOPRO", "Typhoon", "Focus", "DATAMINDS", "INNOMAX", "NEON NEXUS", "Mizon", "302.0|302", "BruteForce", "ProLarpers", "ForkBomb", "w", "STAL", "MES academy", "Unique", "NEXUS", "Obsidian", "National selection|Natural Selection"]'::jsonb)
where id = 'r-tashkent-2026-12';
