-- 0012: the admin Users page for Lumora.
-- adm_people(): every account with how it signs in (Google or Telegram), its Telegram @username,
--   its teams (lead or listed by @username) with the team's status and the person's QR pass,
--   and when it last signed in. Real emails are shown; the bot's placeholder emails are not.
-- adm_demote(): a super admin turns a volunteer, judge or admin back into a participant.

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
        'tg', l.username,
        'tgLinked', l.user_id is not null,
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
            and (m.user_id = p.id or (l.username is not null and m.username = l.username))), '[]'::jsonb)
      ) x
      from profiles p
      left join auth.users u on u.id = p.id
      left join tg_links l on l.user_id = p.id
    ) q), '[]'::jsonb);
end $$;

create or replace function public.adm_demote(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare u profiles;
begin
  perform require_admin(true);
  if uid = auth.uid() then perform fail('ownRole'); end if;
  select * into u from profiles where id = uid;
  if u is null then perform fail('notFound'); end if;
  if u.kind <> 'admin' then return; end if;
  -- a plain participant profile, keeping the name and the date the account was made
  update profiles set kind = 'talent', level = null, status = null, onboarded = true, verification_level = 'unverified',
    data = jsonb_build_object(
      'name', coalesce(u.data ->> 'name', ''), 'createdAt', coalesce(u.data -> 'createdAt', to_jsonb(u.created_at)),
      'age', null, 'bio', '', 'cat', '', 'city', '', 'demo', false, 'avail', '', 'photo', '', 'roles', '[]'::jsonb,
      'badges', '[]'::jsonb, 'github', '', 'region', '', 'skills', '[]'::jsonb, 'project', '', 'headline', '', 'linkedin', '',
      'projects', '[]'::jsonb, 'verified', false, 'consentAt', '', 'education', jsonb_build_object('year', '', 'level', '', 'program', '', 'institution', ''),
      'languages', '[]'::jsonb, 'onboarded', true, 'portfolio', '', 'experience', '[]'::jsonb, 'workFormats', '[]'::jsonb,
      'verification', '{"level":"unverified","proof":"","proofValue":"","requestedAt":"","reviewedAt":"","note":""}'::jsonb,
      'emailConfirmed', true, 'expectedStipend', '')
  where id = uid;
  perform audit_log('admin.demote', coalesce(u.data ->> 'name', ''), coalesce(u.level, ''));
end $$;

revoke execute on function public.adm_people(), public.adm_demote(uuid) from public, anon;
grant execute on function public.adm_people(), public.adm_demote(uuid) to authenticated;
