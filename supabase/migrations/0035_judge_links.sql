-- 0035: judge links (owner, 13 Dec 2026). A judge opens #/judge/<token> and is signed in as the
-- judge account of that link ("Judge 1" ...), with no registration, Telegram or Google. The bot
-- (tg-bot, action "judge_login") makes the account the first time and gives the browser a session,
-- as it does for Telegram sign-in; the same link always opens the same account, on any device, so
-- a judge's scores stay in one column. The account is an admin of level "judge": it sees only the
-- judging screen and the sent projects (presentations included).
-- Admins see the links on the judging page and can turn a link off: the account then loses the
-- judge rights and the link stops working.
-- A turned-off judge keeps kind "admin" with level "revoked", which is_admin, is_staff and is_judge
-- now leave out (they are otherwise as in 0009).
-- Changes: new table judge_links; new functions judge_link_find, judge_link_bind (bot only),
-- adm_judge_links, adm_judge_link_create, adm_judge_link_revoke; five links for Tashkent.

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and kind = 'admin' and coalesce(level, '') not in ('volunteer', 'judge', 'revoked'))
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and kind = 'admin' and coalesce(level, '') not in ('judge', 'revoked'))
$$;

create or replace function public.is_judge() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and kind = 'admin' and coalesce(level, '') not in ('volunteer', 'revoked'))
$$;

create table if not exists public.judge_links (
  id text primary key default new_id('jl'),
  token text not null unique,
  label text not null,
  hackathon_id text references public.hackathons (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  used_at timestamptz,
  revoked_at timestamptz
);
alter table public.judge_links enable row level security;
revoke all on public.judge_links from public, anon, authenticated;

-- the bot: the link of a token, or null when it is unknown or turned off
create or replace function public.judge_link_find(tok text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', l.id, 'label', l.label, 'userId', l.user_id)
  from judge_links l where l.token = tok and l.revoked_at is null and length(coalesce(tok, '')) >= 32
$$;

-- the bot: the account just made for a link becomes its judge
create or replace function public.judge_link_bind(lid text, uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l judge_links;
begin
  select * into l from judge_links where id = lid and revoked_at is null;
  if l.id is null then perform fail('notFound'); end if;
  insert into profiles (id, kind, level, onboarded, data)
  values (uid, 'admin', 'judge', true, jsonb_build_object('name', l.label, 'level', 'judge', 'createdAt', now(), 'judgeLink', l.id))
  on conflict (id) do update set kind = 'admin', level = 'judge', status = null, onboarded = true,
    data = jsonb_build_object('name', l.label, 'level', 'judge', 'createdAt', now(), 'judgeLink', l.id);
  update judge_links set user_id = uid, used_at = now() where id = lid;
end $$;

create or replace function public.adm_judge_links() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', l.id, 'label', l.label, 'token', l.token, 'hackathonId', l.hackathon_id,
        'used', l.user_id is not null, 'usedAt', l.used_at, 'revoked', l.revoked_at is not null,
        'scores', (select count(*) from scores s where s.judge_id = l.user_id))
      order by l.revoked_at nulls first, l.created_at, l.label)
    from judge_links l), '[]'::jsonb);
end $$;

create or replace function public.adm_judge_link_create(hid text, lbl text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l judge_links; nm text := left(btrim(coalesce(lbl, '')), 60);
begin
  perform require_admin();
  if nm = '' then nm := 'Judge ' || ((select count(*) from judge_links) + 1); end if;
  insert into judge_links (token, label, hackathon_id)
  values (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), nm, nullif(hid, ''))
  returning * into l;
  perform audit_log('judge.link', nm, 'create');
  return jsonb_build_object('id', l.id, 'label', l.label, 'token', l.token);
end $$;

-- turning a link off also takes the judge rights from its account (scores already given stay)
create or replace function public.adm_judge_link_revoke(lid text) returns void
language plpgsql security definer set search_path = public as $$
declare l judge_links;
begin
  perform require_admin();
  update judge_links set revoked_at = now() where id = lid and revoked_at is null returning * into l;
  if l.id is null then perform fail('notFound'); end if;
  if l.user_id is not null then
    update profiles set level = 'revoked', data = data || jsonb_build_object('level', 'revoked')
    where id = l.user_id and kind = 'admin' and level = 'judge';
  end if;
  perform audit_log('judge.link', l.label, 'revoke');
end $$;

revoke execute on function public.judge_link_find(text), public.judge_link_bind(text, uuid) from public, anon, authenticated;
grant execute on function public.judge_link_find(text), public.judge_link_bind(text, uuid) to service_role;
revoke execute on function public.adm_judge_links(), public.adm_judge_link_create(text, text), public.adm_judge_link_revoke(text) from public, anon;
grant execute on function public.adm_judge_links(), public.adm_judge_link_create(text, text), public.adm_judge_link_revoke(text) to authenticated;

-- five links for the Tashkent round of 13 Dec 2026 (owner)
insert into judge_links (token, label, hackathon_id)
select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'Судья ' || n, 'r-tashkent-2026-12'
from generate_series(1, 5) as n
where not exists (select 1 from judge_links);
