# Lumora

Lumora runs one-day IT case competitions for students in Uzbek cities. Never call them hackathons anywhere people can see it (owner, 30 Dec 2026: it confuses admission officers): "IT case competition" in English, "IT-кейс-чемпионат" in Russian, "IT keys musobaqasi" in Uzbek, then "competition", "чемпионат", "musobaqa". The code and the database keep their old names (`hackathons` table, `hackathonId`). The site shows the dates and results, registers teams and takes their projects; the same code holds the participant's account and the admin. It runs on a real backend: Supabase (Postgres, Auth, Realtime, Edge Function `tg-bot` for the Telegram bot `@Lumora_connect_bot`). Notes for later live in `TODO.md`.

Lumora Connect (jobs, companies, swipes, chat) was removed from the site, the account and the admin on 29 Dec 2026 by the owner: do not bring it back unless asked. Its tables stay in the database untouched; the last version with it is the git tag `archive/site-2026-12`.

## Priority
- The owner's direct instructions in chat come first. When the owner asks for something that goes against a rule in this file or in a project skill, do what the owner asked and mention in one line which rule it overrides.
- One version: `main`, published at the site root. Old versions (/v4/, /v5/, the light and landing variants) were archived on 2 Dec 2026 as git tags `archive/<name>`; their addresses redirect to the root. Restore one by checking out its tag.
- The database is live and shared by everyone: change it only through a new file in `supabase/migrations/`, adding before removing. There is no separate test database.

## Structure
- Public site (`src/site`): home `#/` (`Home.tsx`), all competitions `#/competitions` and the page of one `#/competitions/:id` (`Rounds.tsx`), `#/about`, `#/partners`, `#/contacts` (`About.tsx`). Frame, header, footer and smooth scroll: `Site.tsx`. Texts: `src/i18n/dict/site.ts`, one row per string (ru, uz, en).
- The competitions on the site come from the database (`src/site/data.ts`): an event published in the admin, its registration, results and places show up by themselves. `src/content/lumora.ts` only adds what the database does not have; figures and names listed there as `placeholder` are stand-ins and are not shown.
- The tiles (`src/site/mosaic`): one set of 3D ceramic tiles for the whole page on a fixed canvas behind the text. A page marks where they go with `data-mosaic="wall|dial|map|podium|frieze"`; scrolling to the next shape starts a flight of the same tiles, which then plays to the end by itself, and back when the reader scrolls back (owner). Captions with `.when-laid` show once the shape stands. `tiles.ts` geometry and the glaze shader, `shapes.ts` the layouts, `engine.ts` the movement (loads after the text, Three.js), `state.ts` what the page tells the tiles (time on the dial, rounds per region, region pointed at). `.sheet` in `index.css` keeps flying tiles from passing under text. Without WebGL `public/photos/wall.webp` stands in for the wall.
- Auth (`src/auth/*`): sign in and a short sign-up through Telegram or Google.
- Account (`src/app/*`): Events (`HackathonsTab.tsx`: team registration, pass, project links) and Profile (`ProfileTab.tsx`), notifications.
- Admin (`src/admin/*`, lazy-loaded): overview with system status, users (roles: super, moderator, volunteer, judge), events (editor, teams, results, bot broadcast and survey), form entries, check-in desk `#/admin/checkin`, results, judging, projects, audit. Volunteers see only the desk; the database does not count them as admins (`is_admin()` vs `is_staff()`).
- Bot messages from the database go through `bot_outbox` (migration 0008): insert a row and the bot sends it; texts live in the bot.
- GitHub Actions: `deploy.yml` (site), `keepalive.yml` (daily ping so the free Supabase does not pause), `backup.yml` (encrypted daily backup; needs secrets SUPABASE_DB_URL and BACKUP_PASSPHRASE).
- Hash routes: list and guards in `src/App.tsx`, parsing in `src/lib/router.ts`, which also turns the old `#/hackathons` addresses into `#/competitions`.
- Backend (`src/api`): `supabase.ts` client, `db.ts` in-memory cache filled from Supabase and kept fresh by Realtime (`getDb()` reads synchronously), `index.ts` the API (reads from the cache, every write is a database function), `social.ts` sign-in, `hooks.ts`. Database schema, access rules and functions: `supabase/migrations/`. Bot: `supabase/functions/tg-bot/index.ts` (its `CHANNEL` is `@thelumoraa`). Shared primitives in `src/components/form.tsx` and `src/components/ui.tsx`.
- Real Lumora facts, past rounds, winning projects and photos: `src/content/lumora.ts`, `src/content/cases.ts`, `public/photos`. Never attribute sample people to real rounds.

## Languages
Uzbek (Latin), Russian and English. `src/i18n/index.tsx` has `t("area.key", vars)`, `tp()` for plurals, `useLang()`, `locale()` and `trackLabel()`. Dictionaries are per area in `src/i18n/dict/<area>.ts`, each with en, ru and uz. Every visible string goes through them, including API errors and notifications (`api.ts`).

## Stack
Vite + React 18 + TypeScript, Tailwind v4 (`@import "tailwindcss"` in `src/index.css`, tokens in `@theme`), Three.js, Framer Motion, Lenis, lucide-react, self-hosted fonts via @fontsource. `base: "./"` in vite.config so the build works on GitHub Pages. Deploy workflow in `.github/workflows/deploy.yml`: every push to `main` publishes the site root.

## Design rules
- "Koshin" (live since 29 Dec 2026): white plaster and one strong thing, the glazed star-and-cross tiles of Khiva and Samarkand. Everything else stays quiet: no second effect next to the tiles, no decoration for its own sake.
- Turned down by the owner before: a copy of HackDuke, flat cartoon shapes, a toy 3D city, photo views with a fairy or cursor companion. Do not bring them back.
- Every shape of the tiles says something true: the dial is the real programme (a star is ten minutes), the map is the real rounds, the columns are the real winners.
- Colours are tokens in `src/index.css` (light and dark): lapis for actions and links, saffron (`lamp`, `btn.go`) only for signing up for a competition, turquoise and white in the tiles. No hex colours in components.
- Fonts: Podkova for headings and big numbers (`font-display`), Golos Text for everything else. Both have Cyrillic and Uzbek letters.
- Avoid what gives away a generated page: small labels above headings, pill badges, rows of big statistics, three equal cards, gradients, glow, blurred blobs, numbered decoration, fade-in on every block. Lists and tables with thin lines instead of cards on the public site; cards only in the account and admin.
- Texts: plain and concrete, as a person would say it. No slogans built on contrasts, no invented figures.
- Header: a solid panel, always on screen, with every tab visible at every width (owner). No icons in it.
- Logo: white shield with the blue mark on a blue rounded tile, like `Logo.jpg` (paths in `src/components/Logo.tsx`).
- Radius: controls `rounded-lg`, photos and cards `rounded-xl`, modals `rounded-2xl`. Sentence case, no all-caps labels. Text at least 12px, tap targets at least 44px on phones.
- The tiles move also when the system asks for reduced motion (owner, `MOTION_ALWAYS` in `src/lib/motion.ts`). Keep everything usable at 360px with no horizontal scroll.

## Commands
`npm run dev` starts the dev server on http://localhost:5173. `npm run build` type-checks and builds into `dist`.

## Working rules (from the owner)
- A removal or fix applies everywhere: site, admin, Telegram Mini App and bot texts. Search the code to confirm nothing was missed. Never put back or redo something the owner removed unless asked.
- No demo or invented data in the live database. Test rows made during a check are deleted afterwards.
- Places left are never shown to participants (admin numbers only). Team limit is the event's "Max teams", 0 means no limit.
- One Telegram is one account: accounts are tied to the Telegram id, not the @username.
- QR pass: personal, given by the bot to a member who confirms their place (after organizers ask teams to confirm) while subscribed to the channel.
- Never type passwords. When Supabase or another site needs a sign-in, ask the owner to sign in in the browser pane.
- The owner writes in Russian: answer in Russian, plainly, and say what was checked and what was not.

## Two computers (owner's PC and laptop, since 12 Dec 2026)
The owner works with Claude Code on two computers. GitHub is the only shared place, so:
- Start every task with `git pull --rebase origin main`. If there are uncommitted changes you did not make, leave them alone and ask.
- Finish every task with a commit and `git push origin main`, so the other computer sees it. Never leave work only on one computer.
- After each task add an entry at the top of `WORKLOG.md`: date, computer (PC or laptop), what changed, commit, what was applied by hand in Supabase (migrations, bot deploy) and what is left. The other computer reads it before starting.
- Migration numbers: take the next free number after `git pull`; if two computers used the same number, rename the later file (nothing to re-run).

## Applying database changes and deploying the bot
- A migration is applied by hand in the Supabase SQL editor (project `ijynoxlgcpsckrepbyhw`): push the commit, open the SQL editor, paste the file, Run, confirm the "destructive operation" dialog when it appears, then check the result with a select. Write in `WORKLOG.md` that it was applied.
- The bot is deployed in Supabase: Edge Functions, `tg-bot`, Code tab. First check that the code there is the previous committed version, then replace it with the new file and press "Deploy updates". Check it at https://ijynoxlgcpsckrepbyhw.supabase.co/functions/v1/tg-bot (should say the webhook is set and the channel is "administrator").
- The site deploys itself on every push to `main` (GitHub Actions, about 1–2 minutes).

