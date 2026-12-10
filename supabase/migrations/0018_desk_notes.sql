-- 0018: a short note on a person at the check-in desk ("strong in backend", "designer, Figma").
-- Volunteers ask people in the merge group what they are good at and write it next to their
-- name, so new teams come out balanced. The note stays on the person's team row, also when the
-- desk moves them to another team.

alter table public.team_members add column if not exists note text not null default '';

create or replace function public.desk_note(mid text, note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_staff();
  update team_members set note = left(trim(coalesce(desk_note.note, '')), 120) where id = mid;
  if not found then perform fail('notFound'); end if;
end $$;

create or replace function public.desk_pool_list(hid text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_staff();
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'username', m.username,
      'arrivedAt', m.arrived_at, 'teamId', t.id, 'teamName', t.data ->> 'teamName', 'note', m.note) order by m.pooled_at)
    from team_members m join teams t on t.id = m.team_id
    where m.hackathon_id = hid and m.pooled_at is not null and m.declined_at is null), '[]'::jsonb);
end $$;

revoke execute on function public.desk_note(text, text) from public, anon;
grant execute on function public.desk_note(text, text) to authenticated;
