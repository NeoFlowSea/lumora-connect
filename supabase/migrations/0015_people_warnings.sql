-- 0015: the Users page warns about accounts nobody can sign in to (old Telegram sign-in) and about
-- two accounts with the same Telegram, so a role is not given to the wrong one (owner, 10 Dec 2026:
-- a volunteer role went to the old account and the panel never showed up).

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
              'pass', exists (select 1 from passes ps where ps.hackathon_id = h.id and ps.tg_id = coalesce(m.tg_id, l.tg_id)))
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

