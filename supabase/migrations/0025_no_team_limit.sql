-- 0025: no limit on the number of teams (owner, 11 Dec 2026). Everyone can register; if too many
-- people sign up, the organizers decide later, using the confirmation request 2-3 days before.
-- team_register is the one from 0024 without the maxTeams check, and maxTeams is set to 0 on every
-- event that is not over, so nothing anywhere counts places.

update public.hackathons set data = data || jsonb_build_object('maxTeams', 0, 'updatedAt', now())
where status not in ('finished', 'cancelled');

create or replace function public.team_register(hid text, input jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  me profiles; link tg_links; h hackathons; tid text := new_id('tm'); n int; size int;
  nowl text := to_char(now() at time zone 'Asia/Tashkent', 'YYYY-MM-DD"T"HH24:MI');
  lead_name text; shown jsonb; names text[]; unames text[]; tmin int;
begin
  select * into me from profiles where id = auth.uid();
  if me is null or me.kind <> 'talent' then perform fail('talentOnly'); end if;
  select * into link from tg_links where user_id = me.id;
  if link is null then perform fail('telegramRequired'); end if;
  select * into h from hackathons where id = hid;
  if h is null then perform fail('eventNotFound'); end if;
  if h.status <> 'registration_open' then perform fail('regNotOpen'); end if;
  if coalesce(h.data ->> 'regClose', '') <> '' and nowl > h.data ->> 'regClose' then perform fail('regClosed'); end if;
  if exists (select 1 from teams where hackathon_id = hid and lead_id = me.id) then perform fail('alreadyRegistered'); end if;
  if link.username is not null and exists (select 1 from team_members where hackathon_id = hid and username = link.username and declined_at is null) then
    perform fail('usernameTaken|' || link.username);
  end if;
  select count(*) into n from teams where hackathon_id = hid;
  if trim(coalesce(input ->> 'teamName', '')) = '' then perform fail('noTeamName'); end if;
  if not coalesce((input ->> 'consent')::boolean, false) then perform fail('noConsent'); end if;

  select coalesce(array_agg(c.name), '{}'), coalesce(array_agg(c.username), '{}') into names, unames
    from clean_members(hid, null, link.username, input -> 'members') c;
  size := coalesce(array_length(names, 1), 0) + 1;
  if size > coalesce((h.data ->> 'teamMax')::int, 99) then perform fail('teamMax'); end if;
  -- fewer than the minimum: allowed only with the promise to grow to the minimum by the deadline or
  -- to be merged with another team if selected; such a team agrees to be merged
  tmin := greatest(coalesce((h.data ->> 'teamMin')::int, 1), 1);
  if size < tmin and not coalesce((input ->> 'smallOk')::boolean, false) then perform fail('smallTeam|' || tmin); end if;

  lead_name := coalesce(nullif(me.data ->> 'name', ''), link.username, 'Lead');
  select coalesce(jsonb_agg(case when u is null then nm when nm = '' then '@' || u else nm || ' (@' || u || ')' end), '[]'::jsonb)
    into shown from unnest(names, unames) as m(nm, u);

  insert into teams (id, hackathon_id, lead_id, confirm_code, merge_ok, data)
  values (tid, hid, me.id, replace(gen_random_uuid()::text, '-', ''), size < tmin,
    (input - 'id' - 'hackathonId' - 'leadId' - 'createdAt' - 'members' - 'consent' - 'smallOk')
    || jsonb_build_object('id', tid, 'hackathonId', hid, 'leadId', me.id, 'createdAt', now(),
         'members', jsonb_build_array(lead_name || coalesce(' (@' || link.username || ')', '')) || shown,
         'contact', coalesce('@' || link.username, input ->> 'contact', '')));
  insert into team_members (team_id, hackathon_id, name, username, is_lead, user_id, tg_id)
  values (tid, hid, lead_name, link.username, true, me.id, link.tg_id);
  insert into team_members (team_id, hackathon_id, name, username) select tid, hid, nm, u from unnest(names, unames) as m(nm, u);

  update hackathons set team_count = team_count + 1 where id = hid;
  perform notify(me.id, 'event', 'n.registeredTitle', jsonb_build_object('title', h.data ->> 'title'), 'n.registeredBody', jsonb_build_object('team', input ->> 'teamName'), '#/app/hackathons/' || hid);
  return tid;
end $$;
