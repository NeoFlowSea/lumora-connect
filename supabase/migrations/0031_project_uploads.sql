-- 0031: projects sent by team leads through a link (owner, 13 Dec 2026).
--
-- Teams registered in different places (the platform, the Google Form, paper lists at the venue),
-- so project sending does not depend on the team list. The organizers share one link,
-- #/submit or #/submit/<event id>. A team lead signs in with Telegram or Google, types the team
-- name and sends the project: a short description, a link to the code (GitHub or Google Drive)
-- and the presentation as a file or a link. Nobody picks a team from a list, so nobody can send
-- into another team's card. One project per account per event; the lead can edit it until the
-- organizers close sending (the existing data.submitClosed flag, "Close project links" in Results).
--
-- Presentations go to the private storage bucket "project-slides", into the sender's own folder
-- <user id>/...; only the sender and judges or admins (is_judge()) can open them.
-- Admins and judges see every project of an event with adm_projects(), with a note whether a team
-- with the same name is at the check-in desk.
-- Adds only: a table, a bucket with its policies and new functions. Nothing is changed or removed.

-- ---------- table ----------

create table if not exists public.project_uploads (
  id uuid primary key default gen_random_uuid(),
  hackathon_id text not null references public.hackathons (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  team_name text not null,
  description text not null default '',
  project_url text not null default '',
  slides_url text not null default '',
  slides_path text not null default '',
  slides_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (hackathon_id, user_id)
);
alter table public.project_uploads enable row level security;
revoke all on public.project_uploads from anon, authenticated;

-- ---------- storage for presentations ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-slides', 'project-slides', false, 52428800, array[
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.presentation',
  'application/vnd.apple.keynote'])
on conflict (id) do nothing;

drop policy if exists "project slides: upload to own folder" on storage.objects;
create policy "project slides: upload to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-slides' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "project slides: sender and judges read" on storage.objects;
create policy "project slides: sender and judges read" on storage.objects
  for select to authenticated
  using (bucket_id = 'project-slides' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_judge()));

-- ---------- helpers ----------

-- an event takes projects from the day before it starts to two days after, unless it is a draft,
-- cancelled or finished, or the organizers closed sending
create or replace function public.proj_open(h hackathons) returns boolean
language sql stable set search_path = public as $$
  select h.status not in ('draft', 'cancelled', 'finished')
    and not coalesce((h.data ->> 'submitClosed')::boolean, false)
    and left(coalesce(h.data ->> 'start', ''), 10)
        between to_char((now() at time zone 'Asia/Tashkent') - interval '2 days', 'YYYY-MM-DD')
            and to_char((now() at time zone 'Asia/Tashkent') + interval '1 day', 'YYYY-MM-DD')
$$;

create or replace function public.proj_json(p project_uploads) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'hackathonId', p.hackathon_id, 'teamName', p.team_name, 'description', p.description,
    'projectUrl', p.project_url, 'slidesUrl', p.slides_url, 'slidesPath', p.slides_path, 'slidesName', p.slides_name,
    'createdAt', p.created_at, 'updatedAt', p.updated_at)
$$;

-- ---------- for team leads ----------

-- events that take projects now
create or replace function public.proj_events() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'title', h.data ->> 'title', 'city', h.data ->> 'city', 'start', h.data ->> 'start')
    order by h.data ->> 'city'), '[]'::jsonb)
  from hackathons h where proj_open(h)
$$;

-- my project for an event, or null
create or replace function public.proj_mine(hid text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p project_uploads;
begin
  if auth.uid() is null then return null; end if;
  select * into p from project_uploads where hackathon_id = hid and user_id = auth.uid();
  if p.id is null then return null; end if;
  return proj_json(p);
end $$;

create or replace function public.proj_submit(hid text, tname text, descr text, purl text,
  surl text, spath text, sname text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare h hackathons; tn text := left(btrim(coalesce(tname, '')), 80); pu text := btrim(coalesce(purl, ''));
  su text := btrim(coalesce(surl, '')); sp text := btrim(coalesce(spath, '')); p project_uploads;
begin
  if auth.uid() is null or not exists (select 1 from profiles where id = auth.uid()) then perform fail('signInFirst'); end if;
  select * into h from hackathons where id = hid;
  if h.id is null then perform fail('eventNotFound'); end if;
  if not proj_open(h) then perform fail('submitClosed'); end if;
  if tn = '' then perform fail('noTeamName'); end if;
  if pu !~* '^https?://[^ ]+$' then perform fail('badProjectLink'); end if;
  if su <> '' and su !~* '^https?://[^ ]+$' then perform fail('badSlidesLink'); end if;
  -- a file must sit in the sender's own folder
  if sp <> '' and sp not like auth.uid()::text || '/%' then perform fail('badSlidesLink'); end if;
  insert into project_uploads (hackathon_id, user_id, team_name, description, project_url, slides_url, slides_path, slides_name)
  values (hid, auth.uid(), tn, left(btrim(coalesce(descr, '')), 2000), left(pu, 500), left(su, 500), left(sp, 300),
          case when sp = '' then '' else left(coalesce(sname, ''), 200) end)
  on conflict (hackathon_id, user_id) do update set
    team_name = excluded.team_name, description = excluded.description, project_url = excluded.project_url,
    slides_url = excluded.slides_url, slides_path = excluded.slides_path, slides_name = excluded.slides_name, updated_at = now()
  returning * into p;
  return proj_json(p);
end $$;

-- ---------- for admins and judges ----------

create or replace function public.adm_projects(hid text) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform require_judge();
  return coalesce((
    select jsonb_agg(proj_json(p) || jsonb_build_object(
        'by', coalesce(pr.data ->> 'name', ''),
        'tg', l.username,
        'email', case when u.email like '%@telegram.invalid' then null else u.email end,
        'atDesk', exists (select 1 from teams t where t.hackathon_id = p.hackathon_id
                            and lower(btrim(t.data ->> 'teamName')) = lower(p.team_name)),
        'arrived', exists (select 1 from teams t join team_members m on m.team_id = t.id
                            where t.hackathon_id = p.hackathon_id and lower(btrim(t.data ->> 'teamName')) = lower(p.team_name)
                              and m.arrived_at is not null and m.declined_at is null),
        'sameName', (select count(*) from project_uploads q where q.hackathon_id = p.hackathon_id and lower(q.team_name) = lower(p.team_name)))
      order by lower(p.team_name), p.updated_at)
    from project_uploads p
    join profiles pr on pr.id = p.user_id
    left join auth.users u on u.id = p.user_id
    left join tg_links l on l.user_id = p.user_id
    where p.hackathon_id = hid), '[]'::jsonb);
end $$;

-- ---------- grants ----------

revoke execute on function public.proj_events(), public.proj_mine(text),
  public.proj_submit(text, text, text, text, text, text, text), public.adm_projects(text) from public, anon;
grant execute on function public.proj_events(), public.proj_mine(text),
  public.proj_submit(text, text, text, text, text, text, text), public.adm_projects(text) to authenticated;
