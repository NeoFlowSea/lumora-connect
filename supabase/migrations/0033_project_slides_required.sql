-- 0033: the presentation is required when sending a project (owner, 13 Dec 2026): a file, a link or both.
-- Only proj_submit changes (the rest as in 0032).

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
  -- the presentation is required: a file, a link or both
  if su = '' and sp = '' then perform fail('noSlides'); end if;
  insert into project_uploads (hackathon_id, user_id, team_name, description, project_url, slides_url, slides_path, slides_name)
  values (hid, auth.uid(), tn, left(btrim(coalesce(descr, '')), 2000), left(pu, 500), left(su, 500), left(sp, 300),
          case when sp = '' then '' else left(coalesce(sname, ''), 200) end)
  on conflict (hackathon_id, user_id) do update set
    team_name = excluded.team_name, description = excluded.description, project_url = excluded.project_url,
    slides_url = excluded.slides_url, slides_path = excluded.slides_path, slides_name = excluded.slides_name, updated_at = now()
  returning * into p;
  update project_uploads set team_id = proj_team(p) where id = p.id returning * into p;
  return proj_json(p);
end $$;
