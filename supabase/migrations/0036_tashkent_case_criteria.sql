-- Tashkent, 13 Dec 2026: the judges score the six tasks of Case C (Trusted Recreation Information),
-- as on the judges' sheet of the case: 15 + 15 + 15 + 25 + 15 + 15 = 100 points.
-- Only this event changes (data.criteria); the others keep the default from 0034.
-- No scores existed for it when this was written.
update public.hackathons
set data = data || jsonb_build_object('criteria', '[{"key":"mission","max":15},{"key":"market","max":15},{"key":"business","max":15},{"key":"prototype","max":25},{"key":"roadmap","max":15},{"key":"feature","max":15}]'::jsonb)
where id = 'r-tashkent-2026-12';
