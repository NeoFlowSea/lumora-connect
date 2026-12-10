-- 0027: past rounds carried their real team count (or 30) in maxTeams since they were imported in
-- 0002, so the admin lists read "0 of 9 teams". It was never a limit; the round's team count stays in
-- src/content/lumora.ts. Finished and cancelled events get maxTeams 0.

update public.hackathons set data = data || jsonb_build_object('maxTeams', 0)
where status in ('finished', 'cancelled') and coalesce((data ->> 'maxTeams')::int, 0) <> 0;
