-- 0030: the check-in desk works from the list of selected teams (owner, 13 Dec 2026). There are no QR
-- passes this round: the organizers picked teams from the Google Form answers and published a list.
--
-- 1. adm_desk_import(hid, teams): an admin sends the selected teams in order, each with its people
--    (name, Telegram username, phone, lead), parsed on the form answers page. A platform team with the
--    same name is used as it is; otherwise the team is created from the form (lead_id null, like teams
--    made at the desk, data.fromForm). A person already in another, unselected team of the event (same
--    username) is moved into the selected team. Running it again replaces the list. No people data is
--    kept in this file: it comes from the form answers already in the database.
-- 2. desk_search: when an event has selected teams, the desk shows only them (and teams made at the
--    desk), in the list's order; team_json gives the number in the list and where the team came from.
-- 3. team_refresh: the event's team count (registrations) leaves out teams created from the form.

alter table public.team_members add column if not exists phone text;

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
  update hackathons set team_count = (select count(*) from teams where hackathon_id = hid and not coalesce((data ->> 'fromForm')::boolean, false)) where id = hid;
end $$;

create or replace function public.team_json(tid text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'name', t.data ->> 'teamName', 'track', t.data ->> 'track', 'confirmedAt', t.confirmed_at,
    'mergeOk', t.merge_ok, 'madeAtDesk', coalesce((t.data ->> 'madeAtDesk')::boolean, false),
    'no', (t.data ->> 'deskNo')::int, 'fromForm', coalesce((t.data ->> 'fromForm')::boolean, false),
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'name', m.name, 'username', m.username, 'isLead', m.is_lead,
        'confirmedAt', m.confirmed_at, 'arrivedAt', m.arrived_at, 'pooledAt', m.pooled_at)
      order by m.is_lead desc, m.created_at) from team_members m where m.team_id = t.id and m.declined_at is null), '[]'::jsonb))
  from teams t where t.id = tid;
$$;

create or replace function public.desk_search(hid text, q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s text := lower(trim(coalesce(q, ''))); u text := ltrim(lower(trim(coalesce(q, ''))), '@');
  picked boolean := exists (select 1 from teams where hackathon_id = hid and coalesce((data ->> 'selected')::boolean, false));
begin
  perform require_staff();
  return coalesce((
    select jsonb_agg(team_json(x.id) order by x.no nulls last, x.nm)
    from (
      select t.id, lower(t.data ->> 'teamName') nm, (t.data ->> 'deskNo')::int no from teams t
      where t.hackathon_id = hid
        and (not picked or coalesce((t.data ->> 'selected')::boolean, false) or coalesce((t.data ->> 'madeAtDesk')::boolean, false))
        and (s = ''
          or lower(t.data ->> 'teamName') like '%' || s || '%'
          or exists (select 1 from team_members m where m.team_id = t.id and m.declined_at is null
                     and (lower(m.name) like '%' || s || '%' or m.username like '%' || u || '%')))
      limit 300) x), '[]'::jsonb);
end $$;

/** list: [{ "name": "TechStars", "people": [{ "name": "...", "tg": "user", "phone": "+998...", "lead": true }] }] */
create or replace function public.adm_desk_import(hid text, list jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x jsonb; p jsonb; i int := 0; tid text; nm text; u text; oid text; oteam text; osel boolean; olds text[] := '{}';
  used int := 0; made int := 0; moved int := 0; o text;
begin
  perform require_admin();
  if not exists (select 1 from hackathons where id = hid) then perform fail('notFound'); end if;
  -- a new list replaces the old one
  update public.teams set data = data - 'selected' - 'deskNo' where hackathon_id = hid and data ? 'selected';
  for x in select * from jsonb_array_elements(coalesce(list, '[]'::jsonb)) loop
    i := i + 1;
    nm := trim(coalesce(x ->> 'name', ''));
    if nm = '' then continue; end if;
    tid := null;
    select t.id into tid from public.teams t where t.hackathon_id = hid and lower(trim(t.data ->> 'teamName')) = lower(nm)
      order by coalesce((t.data ->> 'fromForm')::boolean, false), t.created_at limit 1;
    if tid is not null then
      update public.teams set data = data || jsonb_build_object('selected', true, 'deskNo', i) where id = tid;
      used := used + 1;
      continue;
    end if;
    tid := new_id('tm');
    insert into public.teams (id, hackathon_id, lead_id, confirm_code, data)
    values (tid, hid, null, replace(gen_random_uuid()::text, '-', ''), jsonb_build_object(
      'id', tid, 'hackathonId', hid, 'leadId', null, 'teamName', nm, 'track', '', 'members', '[]'::jsonb,
      'contact', '', 'github', '', 'portfolio', '', 'motivation', '', 'phone', '', 'createdAt', now(),
      'fromForm', true, 'selected', true, 'deskNo', i));
    made := made + 1;
    for p in select * from jsonb_array_elements(coalesce(x -> 'people', '[]'::jsonb)) loop
      u := nullif(ltrim(lower(trim(coalesce(p ->> 'tg', ''))), '@'), '');
      if coalesce((p ->> 'lead')::boolean, false) then
        update public.teams set data = data || jsonb_build_object('phone', coalesce(p ->> 'phone', ''), 'contact', coalesce('@' || u, '')) where id = tid;
      end if;
      oid := null; oteam := null; osel := false;
      if u is not null then
        select m.id, m.team_id, coalesce((t.data ->> 'selected')::boolean, false) into oid, oteam, osel
        from team_members m join public.teams t on t.id = m.team_id
        where m.hackathon_id = hid and m.username = u and m.declined_at is null limit 1;
      end if;
      if oid is not null and not osel then
        -- the same person registered in another team that was not selected: they come with this one
        update team_members set team_id = tid, name = coalesce(nullif(trim(p ->> 'name'), ''), name),
          is_lead = coalesce((p ->> 'lead')::boolean, false), phone = nullif(p ->> 'phone', ''), pooled_at = null
        where id = oid;
        olds := olds || oteam;
        moved := moved + 1;
      else
        insert into team_members (team_id, hackathon_id, name, username, is_lead, phone)
        values (tid, hid, trim(coalesce(p ->> 'name', '')), case when oid is null then u end,
                coalesce((p ->> 'lead')::boolean, false), nullif(p ->> 'phone', ''));
      end if;
    end loop;
    perform team_refresh(tid);
  end loop;
  foreach o in array olds loop perform team_refresh(o); end loop;
  perform audit_log('desk.import', hid, i || ' teams');
  return jsonb_build_object('teams', i, 'used', used, 'made', made, 'moved', moved);
end $$;
revoke all on function public.adm_desk_import(text, jsonb) from public, anon;
grant execute on function public.adm_desk_import(text, jsonb) to authenticated;
