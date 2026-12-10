-- 0013: messages from super admins through the bot.
-- adm_team_remove(tid, notify, msg): as in 0011, and the "did not pass the selection" message
--   can be the organizers' own text (msg). Without msg the bot sends its standard text in each
--   person's Telegram language.
-- adm_message(uid, msg): a super admin writes to one person through the bot (Users > Details).
--   Reaches the Telegram connected to the account, or the one the person used in a team.

drop function if exists public.adm_team_remove(text, boolean);

create or replace function public.adm_team_remove(tid text, notify boolean, msg text default null) returns int
language plpgsql security definer set search_path = public as $$
declare t teams; h hackathons; sent int := 0; custom text := nullif(trim(coalesce(msg, '')), '');
begin
  perform require_admin(true);
  select * into t from teams where id = tid;
  if t is null then perform fail('notFound'); end if;
  select * into h from hackathons where id = t.hackathon_id;

  if notify then
    insert into bot_outbox (tg_id, kind, vars)
    select distinct x.tg, 'notSelected',
      jsonb_build_object('title', h.data ->> 'title', 'team', t.data ->> 'teamName') || case when custom is null then '{}'::jsonb else jsonb_build_object('text', left(custom, 3500)) end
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

create or replace function public.adm_message(uid uuid, msg text) returns void
language plpgsql security definer set search_path = public as $$
declare tg bigint; nm text; body text := nullif(trim(coalesce(msg, '')), '');
begin
  perform require_admin(true);
  if body is null then perform fail('emptyMessage'); end if;
  select data ->> 'name' into nm from profiles where id = uid;
  if nm is null then perform fail('notFound'); end if;
  select coalesce(
    (select l.tg_id from tg_links l where l.user_id = uid),
    (select m.tg_id from team_members m where m.user_id = uid and m.tg_id is not null order by m.created_at desc limit 1),
    (select s.tg_id from tg_links l join tg_seen s on s.username = l.username where l.user_id = uid limit 1))
  into tg;
  if tg is null then perform fail('noTelegram'); end if;
  insert into bot_outbox (tg_id, kind, vars) values (tg, 'direct', jsonb_build_object('text', left(body, 3500)));
  perform audit_log('user.message', nm, left(body, 120));
end $$;

revoke execute on function public.adm_team_remove(text, boolean, text), public.adm_message(uuid, text) from public, anon;
grant execute on function public.adm_team_remove(text, boolean, text), public.adm_message(uuid, text) to authenticated;
