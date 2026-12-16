-- 0037: the Tashkent round of 13 Dec 2026 is over. The event becomes finished, project links and judging
-- close, the podium is the one the jury announced (with the prizes), and `standings` lists every team:
-- places 1-3 by the jury (score null), places 4-26 by the judges' average out of 100 from the paper sheets
-- (average of each criterion over the judges who scored it, then summed; equal scores share a place).
-- data.results stays empty on purpose: filling it makes the bot message every team (0008 results_announce).
update public.hackathons
set status = 'finished',
    data = data || jsonb_build_object(
      'status', 'finished',
      'submitClosed', true,
      'judgingClosed', true,
      'podium', jsonb_build_array('UTOPIA-v2', 'ForkBomb', 'Claude''s Plan'),
      'places', jsonb_build_array(
        jsonb_build_object('place', 1, 'title', '1st place', 'prize', '1 500 000 UZS'),
        jsonb_build_object('place', 2, 'title', '2nd place', 'prize', '1 000 000 UZS'),
        jsonb_build_object('place', 3, 'title', '3rd place', 'prize', '500 000 UZS')),
      'standings', '[{"place":1,"team":"UTOPIA-v2","score":null},{"place":2,"team":"ForkBomb","score":null},{"place":3,"team":"Claude''s Plan","score":null},{"place":4,"team":"Mizon","score":73.5},{"place":5,"team":"SmartFem AI","score":73.0},{"place":5,"team":"INNOPRO","score":73.0},{"place":7,"team":"1coin","score":70.3},{"place":8,"team":"Furious Five","score":67.8},{"place":9,"team":"W","score":67.5},{"place":10,"team":"Go1","score":66.7},{"place":11,"team":"TechStars","score":65.0},{"place":11,"team":"NEON NEXUS","score":65.0},{"place":13,"team":"MES Academy","score":64.2},{"place":14,"team":"STAL","score":63.5},{"place":15,"team":"NEXUS","score":63.2},{"place":16,"team":"Quintet","score":62.5},{"place":16,"team":"Natural Selection","score":62.5},{"place":18,"team":"Inno","score":60.3},{"place":19,"team":"BruteForce","score":60.0},{"place":20,"team":"INNOMAX","score":55.7},{"place":21,"team":"302","score":55.0},{"place":22,"team":"Unique","score":54.2},{"place":23,"team":"Ulugbek Squad","score":52.7},{"place":24,"team":"Obsidian","score":52.5},{"place":25,"team":"Clawd","score":52.0},{"place":26,"team":"ProLarpers","score":46.0}]'::jsonb,
      'updatedAt', now())
where id = 'r-tashkent-2026-12';

select status, data ->> 'podium' as podium, jsonb_array_length(data -> 'standings') as standings, data ->> 'places' as places
from public.hackathons where id = 'r-tashkent-2026-12';
