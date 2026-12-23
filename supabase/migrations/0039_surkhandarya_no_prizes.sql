-- 0039: Surkhandarya, 13 December 2026: no prizes on the platform (owner, 23 Dec 2026: "leave it empty").
-- The cash prize and the Samsung gifts leave the short text and the description (set in 0023); the
-- three places stay with an empty prize, because the event editor needs at least one place.
-- All three rounds of 13 December are finished since 0037 and 0038; set again here only if one is not.
-- data.results stays empty, so the bot sends nothing.
update public.hackathons
set data = data || jsonb_build_object(
  'short', 'One-day IT case competition with Samsung in Surkhandarya: solve a real case in a team of 4-5 and pitch it to the judges. Free.',
  'description', replace(replace(data ->> 'description',
      E'• A cash prize of up to 5,000,000 so''m\n', ''),
      E'• Special gifts from Samsung\n', ''),
  'places', (select jsonb_agg(p || '{"prize": ""}'::jsonb order by (p ->> 'place')::int) from jsonb_array_elements(data -> 'places') p),
  'updatedAt', now())
where id = 'r-surkhandarya-2026-12';

update public.hackathons
set status = 'finished',
    data = data || jsonb_build_object('status', 'finished', 'submitClosed', true, 'judgingClosed', true, 'updatedAt', now())
where id in ('r-tashkent-2026-12', 'r-namangan-2026-12', 'r-surkhandarya-2026-12') and status <> 'finished';

select string_agg(concat_ws(' | ', id, status, data ->> 'status', data ->> 'places',
    'prize words: ' || ((data ->> 'short') || (data ->> 'description') ~* 'prize|gift')::text), E'\n' order by id)
  || E'\nbot queue, last hour: ' || (select count(*) from public.bot_outbox where created_at > now() - interval '1 hour')
from public.hackathons where data ->> 'start' like '2026-12-13%';
