-- 0022: only team passes are QR passes.
-- Why the bot and the Users page said "QR pass issued" to someone who had none: an old "referral"
-- pass from the 1 Dec 2026 test (given for invited friends, before passes went only to confirmed
-- teams) was still in passes, and these places counted every pass, while /pass and the desk look
-- only at team passes. Now every count and check uses reason = 'team', and the old test data of
-- the friend invites is removed: referral passes, invite codes and counted friends, and expired
-- sign-in requests. (No demo profiles or events were in the database.)

create or replace function public.adm_people() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform require_admin();
  return coalesce((
    select jsonb_agg(x order by x ->> 'createdAt' desc)
    from (
      select jsonb_build_object(
        'id', p.id,
        'kind', p.kind,
        'level', p.level,
        'name', coalesce(p.data ->> 'name', ''),
        'city', coalesce(p.data ->> 'city', ''),
        'verified', p.verification_level = 'verified',
        'badges', coalesce(jsonb_array_length(case when jsonb_typeof(p.data -> 'badges') = 'array' then p.data -> 'badges' end), 0),
        'email', case when u.email like '%@telegram.invalid' then null else u.email end,
        'via', case
          when coalesce(u.raw_app_meta_data ->> 'provider', '') = 'google' then 'google'
          when u.email like '%@telegram.invalid' or coalesce(u.raw_app_meta_data ->> 'provider', '') like '%telegram%' then 'telegram'
          else 'email' end,
        'tg', tu.name,
        'tgLinked', l.user_id is not null or tu.name is not null,
        -- made with the old Telegram sign-in and never connected through the bot: nobody can sign in to it any more
        'oldSignIn', l.user_id is null and coalesce(u.email, '') not like '%@telegram.invalid'
          and exists (select 1 from auth.identities i where i.user_id = p.id and i.provider like '%telegram%')
          and not exists (select 1 from auth.identities i where i.user_id = p.id and i.provider = 'google'),
        -- other accounts with the same Telegram: usually one person signed in two ways
        'sameTg', case when tu.name is null then '[]'::jsonb else coalesce((
          select jsonb_agg(coalesce(o.data ->> 'name', '')) from profiles o
          where o.id <> p.id and tg_username_of(o.id) = tu.name), '[]'::jsonb) end,
        'channelOkAt', p.channel_ok_at,
        'createdAt', p.created_at,
        'lastSignIn', u.last_sign_in_at,
        'teams', coalesce((
          select jsonb_agg(jsonb_build_object(
              'teamId', t.id, 'team', t.data ->> 'teamName',
              'eventId', h.id, 'event', h.data ->> 'title', 'city', h.data ->> 'city', 'start', h.data ->> 'start', 'status', h.status,
              'lead', m.is_lead,
              'confirmed', m.confirmed_at is not null, 'arrived', m.arrived_at is not null,
              'teamConfirmed', t.confirmed_at is not null,
              'pass', exists (select 1 from passes ps where ps.hackathon_id = h.id and ps.reason = 'team' and ps.tg_id = coalesce(m.tg_id, l.tg_id)))
            order by h.data ->> 'start' desc)
          from team_members m
          join teams t on t.id = m.team_id
          join hackathons h on h.id = t.hackathon_id
          where m.declined_at is null
            and (m.user_id = p.id or (tu.name is not null and m.username = tu.name))), '[]'::jsonb)
      ) x
      from profiles p
      left join auth.users u on u.id = p.id
      left join tg_links l on l.user_id = p.id
      left join lateral (select tg_username_of(p.id) as name) tu on true
    ) q), '[]'::jsonb);
end $$;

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
      'passes', (select count(*) from passes p where p.hackathon_id = h.id and p.reason = 'team'),
      'arrived', (select count(*) from team_members m where m.hackathon_id = h.id and m.declined_at is null and m.arrived_at is not null),
      'teamsArrived', (select count(distinct m.team_id) from team_members m where m.hackathon_id = h.id and m.declined_at is null and m.arrived_at is not null),
      'submitted', (select count(*) from submissions s where s.hackathon_id = h.id and jsonb_array_length(s.links) > 0),
      'scored', (select count(distinct s.team_id) from scores s where s.hackathon_id = h.id))
      order by h.data ->> 'start' desc)
    from hackathons h
    where h.status <> 'draft' and (hid is null or h.id = hid)
      and coalesce((h.data ->> 'demo')::boolean, false) = false), '[]'::jsonb);
end $$;

create or replace function public.adm_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return jsonb_build_object(
    'users', (select count(*) from profiles where kind <> 'admin'),
    'telegram', (select count(*) from tg_links),
    'teams', (select count(*) from teams),
    'passes', (select count(*) from passes where reason = 'team'),
    'outboxWaiting', (select count(*) from bot_outbox where sent_at is null),
    'outboxFailed', (select count(*) from bot_outbox where error is not null and created_at > now() - interval '1 day'),
    'lastSent', (select max(sent_at) from bot_outbox),
    'checkedAt', now());
end $$;

delete from public.passes where reason <> 'team';
delete from public.ref_friends;
delete from public.ref_codes;
delete from public.login_requests where created_at < now() - interval '1 hour';
