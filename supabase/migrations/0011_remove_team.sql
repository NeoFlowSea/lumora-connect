-- 0011: a super admin removes a team from an event, with or without telling its members.
-- With notify, every member the bot can reach gets "your team did not pass the selection"
-- (bot_outbox kind 'notSelected'). Members are reached by the Telegram id on their member row,
-- the Telegram connected to their account, or their @username if they ever wrote to the bot.
-- Removing the team removes its members, project links and scores (on delete cascade) and the
-- members' QR passes for that event.

create or replace function public.adm_team_remove(tid text, notify boolean) returns int
language plpgsql security definer set search_path = public as $$
declare t teams; h hackathons; sent int := 0;
begin
  perform require_admin(true);
  select * into t from teams where id = tid;
  if t is null then perform fail('notFound'); end if;
  select * into h from hackathons where id = t.hackathon_id;

  if notify then
    insert into bot_outbox (tg_id, kind, vars)
    select distinct x.tg, 'notSelected', jsonb_build_object('title', h.data ->> 'title', 'team', t.data ->> 'teamName')
    from (
      select coalesce(m.tg_id, l.tg_id, s.tg_id) as tg
      from team_members m
      left join tg_links l on l.user_id = m.user_id
      left join tg_seen s on m.username is not null and s.username = m.username
      where m.team_id = tid and m.declined_at is null
    ) x
    where x.tg is not null;
    get diagnostics sent = row_count;
  end if;

  -- their QR passes for this event stop working too
  delete from passes p
  where p.hackathon_id = t.hackathon_id and p.reason = 'team'
    and p.tg_id in (select coalesce(m.tg_id, l.tg_id) from team_members m left join tg_links l on l.user_id = m.user_id where m.team_id = tid);
  delete from teams where id = tid;
  update hackathons set team_count = (select count(*) from teams where hackathon_id = t.hackathon_id) where id = t.hackathon_id;
  perform audit_log(case when notify then 'team.reject' else 'team.remove' end, t.data ->> 'teamName', h.data ->> 'title');
  return sent;
end $$;

revoke execute on function public.adm_team_remove(text, boolean) from public, anon;
grant execute on function public.adm_team_remove(text, boolean) to authenticated;
