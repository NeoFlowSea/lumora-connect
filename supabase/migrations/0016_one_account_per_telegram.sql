-- 0016: one Telegram, one account.
--
-- How a second account appeared: until 28 Nov 2026 the site signed people in with Supabase's own
-- Telegram sign-in ("custom:telegram"). That sign-in gives a made-up id, not the Telegram id, so no
-- tg_links row was written. The bot sign-in that replaced it finds accounts by the Telegram id in
-- tg_links; it found none and made a new account for the same person.
--
-- 1. legacy_tg_account(username): the old-sign-in account of a Telegram @username that has no
--    tg_links row yet. The bot calls it before making a new account and links that one instead
--    (supabase/functions/tg-bot, accountFor). Only the bot (service role) may call it.
-- 2. The owner's two accounts for @kyoooooox (owner, 10 Dec 2026: "объедини их") become one: the
--    bot account stays (it is the one he signs in to, with his team); anything on the old account
--    moves to it, it keeps the old account's verification, and the old account is removed.

create or replace function public.legacy_tg_account(uname text) returns uuid
language sql stable security definer set search_path = public, auth as $$
  select i.user_id from auth.identities i
  where i.provider like '%telegram%'
    and lower(i.identity_data ->> 'preferred_username') = lower(trim(uname))
    and not exists (select 1 from tg_links l where l.user_id = i.user_id)
  order by i.created_at
  limit 1
$$;
revoke execute on function public.legacy_tg_account(text) from public, anon, authenticated;
grant execute on function public.legacy_tg_account(text) to service_role;

do $$
declare drop_id uuid; keep_id uuid; old_p profiles;
begin
  select l.user_id into keep_id from tg_links l where l.username = 'kyoooooox';
  drop_id := legacy_tg_account('kyoooooox');
  if drop_id is null or keep_id is null or drop_id = keep_id then
    raise notice 'nothing to merge';
    return;
  end if;
  select * into old_p from profiles where id = drop_id;

  -- everything that belongs to the old account moves to the one that stays
  update team_members set user_id = keep_id where user_id = drop_id;
  update teams t set lead_id = keep_id where t.lead_id = drop_id
    and not exists (select 1 from teams x where x.lead_id = keep_id and x.hackathon_id = t.hackathon_id);
  update scores set judge_id = keep_id where judge_id = drop_id
    and not exists (select 1 from scores x where x.judge_id = keep_id and x.team_id = scores.team_id);

  -- the old account was verified by an admin: the account that stays keeps that
  if old_p.verification_level = 'verified' then
    update profiles set verification_level = 'verified',
      data = data || jsonb_build_object('verified', true, 'verification', coalesce(old_p.data -> 'verification',
        jsonb_build_object('level', 'verified', 'proof', 'admin', 'proofValue', 'Lumora', 'requestedAt', now(), 'reviewedAt', now(), 'note', '')))
    where id = keep_id and kind = 'talent';
  end if;

  insert into audit (id, data)
  values (new_id('au'), jsonb_build_object('actorId', null, 'actorName', 'Lumora', 'action', 'user.merge',
    'target', coalesce(old_p.data ->> 'name', ''), 'detail', 'merged into the bot account of @kyoooooox', 'at', now()));

  delete from auth.users where id = drop_id;   -- removes the old profile with it (on delete cascade)
end $$;
