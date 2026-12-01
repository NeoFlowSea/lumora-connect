-- 1. Sign-in through the Lumora bot instead of Telegram's own login page.
--    The site asks the bot function for a one-time request (login_requests), the person opens
--    t.me/Lumora_connect_bot?start=l_<id> and taps "Confirm"; the site, which kept the request's
--    secret, gets a one-time sign-in token. Accounts made this way have a placeholder email
--    tg<id>@telegram.invalid that is never shown and never mailed (".invalid" cannot exist).
--    Email sign-up stays closed: only the bot may create email accounts (app_metadata.lumora_bot).
-- 2. Invites: everyone who talks to the bot gets a personal link t.me/Lumora_connect_bot?start=r_<code>.
--    A friend who opens it and is subscribed to @thelumoraa counts once (also if they were
--    subscribed before). With 3 friends still subscribed the inviter gets a QR pass.
-- 3. Passes: a QR code for entry on the day of the next Lumora hackathon. The QR opens
--    #/admin/checkin?c=<code>, where an organizer marks the entry.

-- ---------- accounts made by the bot: no email to show ----------

create or replace function public.create_profile(uid uuid, email text, confirmed boolean, meta jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  em text := case when coalesce(email, '') ilike '%@telegram.invalid' then '' else coalesce(email, '') end;
  k text := case when meta ->> 'type' = 'company' then 'company' else 'talent' end;
  nm text := coalesce(nullif(trim(meta ->> 'name'), ''), nullif(trim(meta ->> 'full_name'), ''), nullif(trim(meta ->> 'preferred_username'), ''), nullif(split_part(em, '@', 1), ''), 'Lumora');
  city text := coalesce(trim(meta ->> 'city'), '');
  unverified jsonb := '{"level":"unverified","proof":"","proofValue":"","requestedAt":"","reviewedAt":"","note":""}';
  base jsonb;
begin
  base := jsonb_build_object(
    'name', nm, 'city', city, 'createdAt', now(), 'verification', unverified,
    'emailConfirmed', confirmed,
    'consentAt', case when coalesce((meta ->> 'consent')::boolean, false) then now()::text else '' end, 'demo', false);
  if k = 'talent' then
    base := base || jsonb_build_object(
      'cat', coalesce(meta ->> 'cat', ''), 'age', null, 'bio', '', 'skills', '[]'::jsonb, 'project', '',
      'avail', 'Part-time', 'portfolio', '', 'verified', false, 'badges', '[]'::jsonb,
      'photo', coalesce(meta ->> 'avatar_url', meta ->> 'picture', ''), 'headline', '', 'region', city,
      'education', '{"institution":"","level":"","program":"","year":""}'::jsonb,
      'languages', '[]'::jsonb, 'experience', '[]'::jsonb, 'projects', '[]'::jsonb, 'roles', '[]'::jsonb,
      'workFormats', '[]'::jsonb, 'expectedStipend', '', 'github', '', 'linkedin', '');
  else
    base := base || jsonb_build_object(
      'orgKind', case when meta ->> 'orgKind' = 'organization' then 'organization' else 'company' end,
      'tagline', '', 'industry', '', 'size', '', 'about', '', 'tags', '[]'::jsonb, 'website', '',
      'statusNote', '', 'verified', false, 'partner', false, 'hue', '#2552c4',
      'logo', coalesce(meta ->> 'avatar_url', meta ->> 'picture', ''),
      'foundedYear', '', 'benefits', '[]'::jsonb, 'linkedin', '', 'telegram', '');
  end if;

  insert into profiles (id, kind, status, data) values (uid, k, case when k = 'company' then 'pending' end, base);
  insert into profile_private (id, data) values (uid, jsonb_build_object(
    'email', em,
    'contact', case when k = 'company' then em else '' end,
    'cv', null));

  perform notify(uid, 'system', 'n.welcomeTitle', null, case when k = 'talent' then 'n.welcomeTalent' else 'n.welcomeCompany' end, null, '#/onboarding');
  if k = 'company' then
    perform notify_admins('company_status', 'n.newCompanyTitle', null, 'n.newCompanyBody', jsonb_build_object('name', nm), '#/admin/companies');
  end if;
end $$;

-- Email accounts only from the bot; everyone else signs in with Google or the bot.
-- The bot's placeholder address is tg<id>-<check>@telegram.invalid, where <check> comes from the
-- bot token, so nobody can guess it. Supabase inserts the account first and confirms it right
-- after, so a bot account gets its profile when it is confirmed (handle_user_confirmed).
-- Any other email sign-up is refused; a guessed placeholder signed up publicly stays
-- unconfirmed (no mail can reach .invalid) and never gets a profile.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', '') = 'email' then
    if coalesce(new.email, '') ilike 'tg%@telegram.invalid' then
      return new;
    end if;
    raise exception 'emailSignupClosed';
  end if;
  perform create_profile(new.id, new.email, new.email_confirmed_at is not null, coalesce(new.raw_user_meta_data, '{}'::jsonb));
  return new;
end $$;

create or replace function public.handle_user_confirmed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email_confirmed_at is not null and old.email_confirmed_at is null then
    if not exists (select 1 from profiles where id = new.id) and coalesce(new.email, '') ilike 'tg%@telegram.invalid' then
      perform create_profile(new.id, new.email, true, coalesce(new.raw_user_meta_data, '{}'::jsonb));
    else
      update profiles set data = jsonb_set(data, '{emailConfirmed}', 'true') where id = new.id and kind <> 'admin';
    end if;
  end if;
  return new;
end $$;

-- ---------- sign-in requests ----------

create table if not exists public.login_requests (
  id text primary key,
  secret_hash text not null,
  created_at timestamptz not null default now(),
  tg_id bigint,
  tg_username text,
  tg_name text,
  confirmed_at timestamptz,
  used_at timestamptz
);
alter table public.login_requests enable row level security;

-- ---------- invites ----------

create table if not exists public.ref_codes (
  tg_id bigint primary key,
  code text not null unique,
  name text not null default '',
  username text,
  lang text not null default 'ru',
  created_at timestamptz not null default now()
);
alter table public.ref_codes enable row level security;

create table if not exists public.ref_friends (
  friend_tg_id bigint primary key,
  referrer_tg_id bigint not null,
  friend_name text not null default '',
  friend_username text,
  counted_at timestamptz not null default now()
);
create index if not exists ref_friends_referrer on public.ref_friends (referrer_tg_id);
alter table public.ref_friends enable row level security;

-- ---------- passes ----------

create table if not exists public.passes (
  code text primary key,
  tg_id bigint not null,
  hackathon_id text references public.hackathons (id) on delete set null,
  name text not null default '',
  username text,
  reason text not null default 'referral',
  issued_at timestamptz not null default now(),
  checked_in_at timestamptz,
  checked_in_by uuid
);
create unique index if not exists passes_one_per_event on public.passes (tg_id, coalesce(hackathon_id, ''));
alter table public.passes enable row level security;

/** admin: what a pass is, for the check-in page; also the person's team at that event, if any */
create or replace function public.pass_lookup(c text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p passes; h hackathons; team text; acc text;
begin
  perform require_admin();
  select * into p from passes where code = upper(trim(c));
  if p is null then perform fail('passNotFound'); end if;
  select * into h from hackathons where id = p.hackathon_id;
  select t.data ->> 'teamName' into team from team_members m join teams t on t.id = m.team_id
    where m.declined_at is null and (m.tg_id = p.tg_id or (p.username is not null and m.username = p.username))
      and (p.hackathon_id is null or m.hackathon_id = p.hackathon_id)
    limit 1;
  select pr.data ->> 'name' into acc from tg_links l join profiles pr on pr.id = l.user_id where l.tg_id = p.tg_id;
  return jsonb_build_object(
    'code', p.code, 'name', coalesce(nullif(acc, ''), p.name), 'username', p.username,
    'event', h.data ->> 'title', 'eventId', p.hackathon_id, 'team', team,
    'issuedAt', p.issued_at, 'checkedInAt', p.checked_in_at);
end $$;

create or replace function public.pass_checkin(c text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  update passes set checked_in_at = now(), checked_in_by = auth.uid() where code = upper(trim(c)) and checked_in_at is null;
  return pass_lookup(c);
end $$;

/** admin: passes for an event (or all), newest first */
create or replace function public.passes_list() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name, 'username', p.username, 'event', h.data ->> 'title',
      'issuedAt', p.issued_at, 'checkedInAt', p.checked_in_at) order by p.issued_at desc)
    from passes p left join hackathons h on h.id = p.hackathon_id), '[]'::jsonb);
end $$;

revoke execute on function public.pass_lookup(text), public.pass_checkin(text), public.passes_list() from public, anon;
grant execute on function public.pass_lookup(text), public.pass_checkin(text), public.passes_list() to authenticated;
