-- 0020: who uses the bot and where it is.
-- Telegram cannot list the chats a bot is in, so the bot keeps its own list: every time it is
-- added to, removed from or changed in a channel or group, Telegram sends it a "my_chat_member"
-- update and the bot writes it here (supabase/functions/tg-bot). Chats it joined before this
-- list existed show up the next time anything changes there; the main channel is also checked
-- live on the overview page.
-- adm_bot_stats(): people who wrote to the bot, active in the last 7 days, their Telegram
-- languages, how many connected the bot to a Lumora account, and the chats list.

create table if not exists public.bot_chats (
  chat_id bigint primary key,
  title text not null default '',
  username text,
  type text not null default '',
  status text not null default '',
  at timestamptz not null default now()
);
alter table public.bot_chats enable row level security;
revoke all on public.bot_chats from anon, authenticated;

create or replace function public.adm_bot_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return jsonb_build_object(
    'people', (select count(*) from tg_seen),
    'week', (select count(*) from tg_seen where at > now() - interval '7 days'),
    'today', (select count(*) from tg_seen where at > now() - interval '1 day'),
    'linked', (select count(*) from tg_links),
    'langs', coalesce((select jsonb_object_agg(l, n) from (
      select coalesce(nullif(split_part(lang, '-', 1), ''), '?') as l, count(*) as n from tg_seen group by 1) q), '{}'::jsonb),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('title', title, 'username', username, 'type', type, 'status', status, 'at', at) order by at desc)
      from bot_chats), '[]'::jsonb));
end $$;

revoke execute on function public.adm_bot_stats() from public, anon;
grant execute on function public.adm_bot_stats() to authenticated;
