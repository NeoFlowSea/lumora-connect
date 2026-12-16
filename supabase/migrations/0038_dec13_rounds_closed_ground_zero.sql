-- 0038: all three rounds of 13 December 2026 are over.
-- Tashkent was held at Ground Zero (owner, 16 Dec), not School 21 as set in 0023.
-- Namangan and Surkhandarya become finished like Tashkent (0037): project links and judging close.
-- Their results are not published (no podium, no standings); data.results stays empty, so the bot
-- sends nothing (0008 results_announce fires only when results are filled).
update public.hackathons
set data = data || jsonb_build_object('venue', 'Ground Zero', 'updatedAt', now())
where id = 'r-tashkent-2026-12';

update public.hackathons
set status = 'finished',
    data = data || jsonb_build_object('status', 'finished', 'submitClosed', true, 'judgingClosed', true, 'updatedAt', now())
where id in ('r-namangan-2026-12', 'r-surkhandarya-2026-12');

select string_agg(concat_ws(' | ', id, status, data ->> 'venue', data ->> 'submitClosed', data ->> 'judgingClosed', jsonb_array_length(coalesce(data -> 'standings', '[]'::jsonb))), E'\n' order by id)
from public.hackathons where data ->> 'start' like '2026-12-13%';
