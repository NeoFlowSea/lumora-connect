-- 0014: Telegram for accounts from the old Telegram sign-in (Supabase "custom:telegram", before the
-- bot sign-in). Those accounts have no tg_links row; their @username is only in auth.identities
-- (identity_data.preferred_username). The Users page showed them as "signs in with Telegram" and
-- "Telegram not connected" at the same time. From now on a person's Telegram is:
--   the one connected through the bot (tg_links), otherwise the old sign-in's @username.
-- The site no longer offers the old sign-in (only Google and the bot), so no new such accounts.

create or replace function public.tg_username_of(uid uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select coalesce(
    (select l.username from tg_links l where l.user_id = uid),
    (select lower(i.identity_data ->> 'preferred_username') from auth.identities i
      where i.user_id = uid and i.provider like '%telegram%' and coalesce(i.identity_data ->> 'preferred_username', '') <> ''
      order by i.created_at desc limit 1))
$$;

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

-- the bot can also reach an old-sign-in account if that @username ever wrote to the bot
create or replace function public.adm_message(uid uuid, msg text) returns void
language plpgsql security definer set search_path = public as $$
declare tg bigint; nm text; body text := nullif(trim(coalesce(msg, '')), ''); uname text := tg_username_of(uid);
begin
  perform require_admin(true);
  if body is null then perform fail('emptyMessage'); end if;
  select data ->> 'name' into nm from profiles where id = uid;
  if nm is null then perform fail('notFound'); end if;
  select coalesce(
    (select l.tg_id from tg_links l where l.user_id = uid),
    (select m.tg_id from team_members m where m.user_id = uid and m.tg_id is not null order by m.created_at desc limit 1),
    (select s.tg_id from tg_seen s where uname is not null and s.username = uname limit 1))
  into tg;
  if tg is null then perform fail('noTelegram'); end if;
  insert into bot_outbox (tg_id, kind, vars) values (tg, 'direct', jsonb_build_object('text', left(body, 3500)));
  perform audit_log('user.message', nm, left(body, 120));
end $$;

revoke execute on function public.tg_username_of(uuid) from public, anon, authenticated;

-- the Tashkent venue is not confirmed for 13 December (owner, 10 Dec): "venue to be announced"
update public.hackathons set data = data || jsonb_build_object('venue', '', 'short', 'One-day IT case competition with Samsung in Tashkent.', 'updatedAt', now())
where id = 'r-tashkent-2026-12';
