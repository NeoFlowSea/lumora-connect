-- 0028: answers of the Google Form checked by hand (owner, 11 Dec 2026: "check them yourself and
-- give exact numbers"). One row per checked answer, kept apart from form_entries so a new sync of
-- the sheet never removes it. members is the corrected member list when the free text could not
-- be read right (null: the list read from the text is right). The sheet itself is not changed.
-- The rows themselves hold names and phones, so they are added in the Supabase SQL editor, not here.

create table if not exists public.form_checks (
  row_key text primary key,
  members jsonb,
  checked_at timestamptz not null default now()
);
alter table public.form_checks enable row level security;
revoke all on public.form_checks from anon, authenticated;

create or replace function public.adm_form_entries() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin(false);
  return jsonb_build_object(
    'sync', (select jsonb_build_object('finishedAt', finished_at, 'rows', rows, 'error', error) from form_sync where id = 1),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'hackathonId', f.hackathon_id, 'city', f.city, 'submittedAt', f.submitted_at, 'hasTeam', f.has_team,
        'leadName', f.lead_name, 'leadTg', f.lead_tg, 'phone', f.phone, 'teamName', f.team_name,
        'membersRaw', f.members_raw, 'experience', f.experience, 'motivation', f.motivation,
        'checked', c.row_key is not null, 'checkedMembers', c.members
      ) order by f.submitted_at)
      from form_entries f left join form_checks c on c.row_key = f.row_key), '[]'::jsonb));
end $$;
