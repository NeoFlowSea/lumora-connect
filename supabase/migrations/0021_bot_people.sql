-- 0021: the people who use the bot, for Overview > Telegram bot > Details.
-- tg_seen gets the person's name, when the bot first saw them, and when they blocked it.
-- Telegram tells the bot when someone blocks or unblocks it (my_chat_member in the private chat),
-- and a message to a person who blocked it fails with 403; both set blocked_at. Writing to the bot
-- again clears it. Deleting the chat without blocking is not reported by Telegram, so it can't be
-- seen.
-- adm_bot_people(): everyone the bot knows, newest first, with their Lumora account and teams.

alter table public.tg_seen
  add column if not exists name text,
  add column if not exists first_at timestamptz,
  add column if not exists blocked_at timestamptz;
update public.tg_seen set first_at = at where first_at is null;
alter table public.tg_seen alter column first_at set default now();

create or replace function public.adm_bot_people() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'username', s.username,
        'name', coalesce(s.name, ''),
        'lang', s.lang,
        'firstAt', coalesce(s.first_at, s.at),
        'lastAt', s.at,
        'blockedAt', s.blocked_at,
        'account', (select p.data ->> 'name' from tg_links l join profiles p on p.id = l.user_id where l.tg_id = s.tg_id),
        'accountId', (select l.user_id from tg_links l where l.tg_id = s.tg_id),
        'teams', (select count(distinct m.team_id) from team_members m
                  where m.declined_at is null and (m.tg_id = s.tg_id or (s.username is not null and m.username = s.username))))
      order by coalesce(s.first_at, s.at) desc)
    from tg_seen s), '[]'::jsonb);
end $$;

-- the overview numbers also count who blocked the bot
create or replace function public.adm_bot_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return jsonb_build_object(
    'people', (select count(*) from tg_seen),
    'week', (select count(*) from tg_seen where at > now() - interval '7 days'),
    'today', (select count(*) from tg_seen where at > now() - interval '1 day'),
    'linked', (select count(*) from tg_links),
    'blocked', (select count(*) from tg_seen where blocked_at is not null),
    'langs', coalesce((select jsonb_object_agg(l, n) from (
      select coalesce(nullif(split_part(lang, '-', 1), ''), '?') as l, count(*) as n from tg_seen group by 1) q), '{}'::jsonb),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('title', title, 'username', username, 'type', type, 'status', status, 'at', at) order by at desc)
      from bot_chats), '[]'::jsonb));
end $$;

revoke execute on function public.adm_bot_people() from public, anon;
grant execute on function public.adm_bot_people() to authenticated;
