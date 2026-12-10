-- 0017: a person changes their Telegram @username.
-- Accounts and passes follow the Telegram id, but a team member added by @username is found by
-- that @username until the person first writes to the bot or signs in. When the bot notices a new
-- @username for a Telegram id it already knows (tg_seen), it calls tg_rename(): the account's
-- link, and every team row of that person (by Telegram id, or by the old @username) get the new
-- @username and the Telegram id, and the team's shown member list is refreshed.
-- Only the bot (service role) calls it.

create or replace function public.tg_rename(tgid bigint, old_name text, new_name text) returns int
language plpgsql security definer set search_path = public as $$
declare
  o text := lower(nullif(trim(coalesce(old_name, '')), ''));
  nw text := lower(nullif(trim(coalesce(new_name, '')), ''));
  tid text;
  n int := 0;
begin
  if nw is not null then
    update tg_links set username = nw where tg_id = tgid and username is distinct from nw;
  end if;

  for tid in
    with changed as (
      update team_members m set username = coalesce(nw, m.username), tg_id = tgid
      where m.declined_at is null
        and (m.tg_id = tgid or (o is not null and m.username = o and m.tg_id is null))
        and (m.username is distinct from coalesce(nw, m.username) or m.tg_id is distinct from tgid)
        -- the new @username may already be listed in that event: then that row stays as it is
        and not (nw is not null and exists (select 1 from team_members x where x.hackathon_id = m.hackathon_id and x.username = nw and x.id <> m.id))
      returning m.team_id
    )
    select distinct team_id from changed
  loop
    n := n + 1;
    perform team_refresh(tid);
  end loop;
  return n;
end $$;

revoke execute on function public.tg_rename(bigint, text, text) from public, anon, authenticated;
grant execute on function public.tg_rename(bigint, text, text) to service_role;
