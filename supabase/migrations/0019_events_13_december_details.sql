-- 0019: the 13 December rounds get their description, who can take part and the day's programme,
-- from Lumora's own event pages on eventflow.uz (the Tashkent and Surkhandarya rounds of 31 Oct and
-- 1 Nov; owner, 10 Dec 2026: "take the information from these pages"). The programme there runs
-- 11:00-16:00, so the rounds now start at 11:00. Venues are not taken from those pages: they were
-- the October venues. Participation is free.

update public.hackathons set data = data || jsonb_build_object(
  'short', 'One-day IT case competition with Samsung in Tashkent: solve a real case in a team and pitch it to the judges. Free.',
  'description', 'Lumora brings its IT Case Competition to Tashkent. Work in a team on a real-world case, build a solution and pitch it to the judges.

How it works
1. Get your case: a real problem in IT, business or technology from a partner company.
2. Work with your team: analyse the problem and build a practical solution.
3. Prepare your pitch: explain your idea, how it works and why it matters.
4. Present to the judges: defend your solution, answer questions and get feedback.

What you get
• Prizes from Samsung for the top three teams
• Hands-on experience solving a real problem
• Teamwork and pitching skills
• Feedback from the judges
• Connections with other motivated students

Participation is free.',
  'eligibility', 'School and university students interested in technology, entrepreneurship, business or problem-solving. You don''t have to be an experienced programmer: creativity, critical thinking and teamwork matter too.',
  'agenda', '[{"time": "11:00", "title": "Registration and check-in"}, {"time": "11:30", "title": "Opening ceremony and the case"}, {"time": "12:00", "title": "Teamwork, session 1"}, {"time": "13:20", "title": "Coffee break"}, {"time": "13:40", "title": "Teamwork, session 2: solution and pitch"}, {"time": "15:00", "title": "Final pitches, results and awards"}]'::jsonb,
  'start', '2026-12-13T11:00', 'end', '2026-12-13T16:00',
  'updatedAt', now())
where id = 'r-tashkent-2026-12';

update public.hackathons set data = data || jsonb_build_object(
  'short', 'One-day IT case competition in Namangan: solve a real case in a team and pitch it to the judges. Free.',
  'description', 'Lumora brings its IT Case Competition to Namangan. Work in a team on a real-world case, build a solution and pitch it to the judges.

How it works
1. Get your case: a real problem in IT, business or technology from a partner company.
2. Work with your team: analyse the problem and build a practical solution.
3. Prepare your pitch: explain your idea, how it works and why it matters.
4. Present to the judges: defend your solution, answer questions and get feedback.

What you get
• Prizes from our partners
• Hands-on experience solving a real problem
• Teamwork and pitching skills
• Feedback from the judges
• Connections with other motivated students

Participation is free.',
  'eligibility', 'School and university students interested in technology, entrepreneurship, business or problem-solving. You don''t have to be an experienced programmer: creativity, critical thinking and teamwork matter too.',
  'agenda', '[{"time": "11:00", "title": "Registration and check-in"}, {"time": "11:30", "title": "Opening ceremony and the case"}, {"time": "12:00", "title": "Teamwork, session 1"}, {"time": "13:20", "title": "Coffee break"}, {"time": "13:40", "title": "Teamwork, session 2: solution and pitch"}, {"time": "15:00", "title": "Final pitches, results and awards"}]'::jsonb,
  'start', '2026-12-13T11:00', 'end', '2026-12-13T16:00',
  'updatedAt', now())
where id = 'r-namangan-2026-12';

update public.hackathons set data = data || jsonb_build_object(
  'short', 'One-day IT case competition in Surkhandarya: solve a real case in a team and pitch it to the judges. Free.',
  'description', 'Lumora brings its IT Case Competition to Surkhandarya. Work in a team on a real-world case, build a solution and pitch it to the judges.

How it works
1. Get your case: a real problem in IT, business or technology from a partner company.
2. Work with your team: analyse the problem and build a practical solution.
3. Prepare your pitch: explain your idea, how it works and why it matters.
4. Present to the judges: defend your solution, answer questions and get feedback.

What you get
• Prizes from our partners
• Hands-on experience solving a real problem
• Teamwork and pitching skills
• Feedback from the judges
• Connections with other motivated students

Participation is free.',
  'eligibility', 'School and university students interested in technology, entrepreneurship, business or problem-solving. You don''t have to be an experienced programmer: creativity, critical thinking and teamwork matter too.',
  'agenda', '[{"time": "11:00", "title": "Registration and check-in"}, {"time": "11:30", "title": "Opening ceremony and the case"}, {"time": "12:00", "title": "Teamwork, session 1"}, {"time": "13:20", "title": "Coffee break"}, {"time": "13:40", "title": "Teamwork, session 2: solution and pitch"}, {"time": "15:00", "title": "Final pitches, results and awards"}]'::jsonb,
  'start', '2026-12-13T11:00', 'end', '2026-12-13T16:00',
  'updatedAt', now())
where id = 'r-surkhandarya-2026-12';
