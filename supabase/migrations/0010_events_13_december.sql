-- 0010: the rounds of 13 December 2026 (Lumora channel, 9 Dec: Tashkent, Namangan and
-- Surkhandarya on 13 December, registration until 12 December; Samsung partners the Tashkent
-- round only, owner 10 Dec). The Tashkent round moved from 6 December. Start time and the
-- Namangan and Surkhandarya venues are not announced yet: 10:00 is a stand-in, venues are empty
-- and can be filled in the admin event editor.

update public.hackathons
set data = data || jsonb_build_object(
      'title', 'Lumora × Samsung · Tashkent',
      'start', '2026-12-13T10:00', 'end', '2026-12-13T18:00',
      'regClose', '2026-12-12T23:59',
      'updatedAt', now())
where id = 'r-tashkent-2026-12';

insert into public.hackathons (id, status, team_count, data)
select v.id, 'registration_open', 0,
  (h.data - 'sponsors')
  || jsonb_build_object(
    'id', v.id, 'title', v.title, 'city', v.city, 'venue', '', 'address', '',
    'short', v.short, 'description', 'Lumora IT case competition.',
    'sponsors', '[]'::jsonb, 'results', '[]'::jsonb, 'podium', '[]'::jsonb, 'participants', 0,
    'createdAt', now(), 'updatedAt', now())
from public.hackathons h,
  (values
    ('r-namangan-2026-12', 'Lumora IT Case · Namangan', 'Namangan', 'One-day IT case competition in Namangan.'),
    ('r-surkhandarya-2026-12', 'Lumora IT Case · Surkhandarya', 'Surkhandarya', 'One-day IT case competition in Surkhandarya.')
  ) as v(id, title, city, short)
where h.id = 'r-tashkent-2026-12'
on conflict (id) do nothing;
