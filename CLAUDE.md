# Lumora Connect

Lumora Connect is the talent network of Lumora IT case competitions in Uzbekistan: students and young tech talent find internships, programs and jobs, companies find verified talent, and a mutual right swipe is a match. Lumora runs one-day IT case competitions across Uzbek cities. The site runs on a real backend: Supabase (Postgres, Auth, Realtime, Edge Function `tg-bot` for the Telegram bot `@Lumora_connect_bot`). Notes for later live in `TODO.md`.

## Priority
- The owner's direct instructions in chat come first. When the owner asks for something that goes against a rule in this file or in a project skill, do what the owner asked and mention in one line which rule it overrides.
- One version: `main`, published at the site root. Old versions (/v4/, /v5/, the light and landing variants) were archived on 2 Dec 2026 as git tags `archive/<name>`; their addresses redirect to the root. Restore one by checking out its tag.
- The database is live and shared by everyone: change it only through a new file in `supabase/migrations/`, adding before removing. There is no separate test database.

## Structure
- Intro splash (`src/components/Splash.tsx`): blue screen with the white shield, then strips wipe right. Shown once per visit; timers sit in a ref with a hard stop.
- Lumora pages `#/about`, `#/hackathons`, `#/partners` (for sponsors, `src/landing/Partners.tsx`), `#/contacts` (`src/landing/pages.tsx`), each a full version of a home section. Core team photos in `public/photos/team`.
- Lumora home `#/` (`src/landing/Home.tsx`, sections in `src/landing/day/sections.tsx`): one hackathon day by the hour. Sunrise hero, who Lumora is, the programme 11:00-16:00, "draw a case" (real cases, `src/content/cases.ts`), podium and past rounds, the night map, next round and partners. Texts in the `home` dictionary area, keys `day.*`.
- Lumora Connect landing `#/connect` (`src/landing/Landing.tsx`): dual-door hero with a calm card deck and job search, real numbers and partners, featured jobs, how it works, real winning projects, next hackathon (the only glitch heading), slogans, FAQ, final CTA.
- Both pages sit in `src/landing/SitePage.tsx` (background, header, footer, phone tab bar `SiteTabs.tsx`). Section links are `#/?to=<id>` and `#/connect?to=<id>` (`sectionLink()` in `src/lib/router.ts`); old anchors like `#talent` are redirected to the Connect page.
- Public pages: jobs list `#/jobs` (`src/app/JobsBrowser.tsx`), job page `#/jobs/:id`, company page `#/company/:id`, `#/privacy`, `#/terms`, 404. `src/pages/PublicFrame.tsx` shows them inside the app shell when signed in, otherwise with the site header and footer.
- Auth (`src/auth/*`): sign in, short sign-up (account type first, consent), forgot, reset and confirm with a Preview mailbox (the mock has no mail server). Onboarding wizard after the first sign-in (`src/onboarding/*`).
- App (`src/app/*`): talent tabs Swipe, Jobs, Events, Profile; company tabs Swipe, Dashboard, Events, Profile; plus Inbox, notifications and talent pages `#/app/talent/:id`. Own profile in `src/app/profile/*` with completeness and verification.
- Admin (`src/admin/*`, lazy-loaded): overview with system status, verification queue, companies, users (roles: super, moderator, volunteer), events (editor, teams, results, bot broadcast and survey), check-in desk `#/admin/checkin` (QR passes, who came, merge group), opportunities, audit. Volunteers (admin level `volunteer`) see only the desk; the database does not count them as admins (`is_admin()` vs `is_staff()`).
- Bot messages from the database go through `bot_outbox` (migration 0008): insert a row and the bot sends it; texts live in the bot.
- Lumora Connect (swipes, jobs, companies) shows "coming soon" except to super admins: `CONNECT_LAUNCHED` in `src/lib/access.ts`.
- GitHub Actions: `deploy.yml` (site), `keepalive.yml` (daily ping so the free Supabase does not pause), `backup.yml` (encrypted daily backup, only when the data changed; needs secrets SUPABASE_DB_URL and BACKUP_PASSPHRASE).
- Hash routes in `src/lib/router.ts`, guards in `src/App.tsx`.
- Backend (`src/api`): `supabase.ts` client, `db.ts` in-memory cache filled from Supabase and kept fresh by Realtime (`getDb()` reads synchronously), `index.ts` the API (reads from the cache, every write is a database function), `social.ts` sign-in through the bot or Google, `hooks.ts` (`useApi`, `useAction`, `useSession`). Database schema, access rules and functions: `supabase/migrations/`. Bot: `supabase/functions/tg-bot/index.ts` (deployed in the Supabase dashboard; its `CHANNEL` is the main channel `@thelumoraa` since 12 Dec 2026, the test channel `@Lumora_test1` is being closed). Shared primitives in `src/components/form.tsx` and `src/components/ui.tsx`.
- Real Lumora facts, past rounds, winning projects and photos: `src/content/lumora.ts`, `public/photos`. Sample people, companies, postings and upcoming events carry `demo: true` and show a "Demo profile" / "Sample" tag. Never attribute sample people to real rounds; never post fake jobs under real company names. Exception the team asked for: past rounds with no published data carry stand-in participant counts and winner names, listed per round in `placeholder` in `lumora.ts`; replace them with real data when known.
- `src/data.ts` holds the track list.

## Languages
Uzbek (Latin), Russian and English. `src/i18n/index.tsx` has `t("area.key", vars)`, `tp()` for plurals, `useLang()`, `locale()` and `trackLabel()`. Dictionaries are per area in `src/i18n/dict/<area>.ts`, each with en, ru and uz. Every visible string goes through them, including API errors and notifications (`api.ts`).

## Stack
Vite + React 18 + TypeScript, Tailwind v4 (`@import "tailwindcss"` in `src/index.css`, tokens in `@theme`), Framer Motion, Lenis, lucide-react, self-hosted fonts via @fontsource. `base: "./"` in vite.config so the build works on GitHub Pages. Deploy workflow in `.github/workflows/deploy.yml`: every push to `main` publishes the site root.

## Design rules
- Concept "Day" (branch `redesign-2026-12`, 26 Dec 2026): Lumora means light and a round is one day, so the site is one hackathon day. Scrolling a site page moves a clock: the flat sky goes dawn, day, sunset, night; the sun is an eight-pointed star of Uzbek tilework, the night has the flag's crescent and twelve stars, an Uzbek city stands on the horizon. Code: `src/landing/day/` (`hour.ts` clock and colours, `Sky.tsx`, `Skyline.tsx`, `Guide.tsx`, `sections.tsx` for the home page). It must not look like hackduke.org or the old site (owner).
- Palette `day`: ink #17174A, logo blue #1E4FA3 for actions by day, lamp yellow #FFC53D for actions by night and in dark mode, dusk rose #F9A081, `night` #1C1A55 for panels. Dark text on lamp and rose, white on blue and night. Per-frame colours go only to elements with `data-scene`; text tokens change on the page only at dusk (restyling the whole page every frame made the scroll stutter). Dark mode is a viewer switch. Hackathon Register buttons stay dark green `go` #15803D. Earlier palettes: `lumora` and `classic` in `src/theme/palettes.css`, switch with `PALETTE` in `src/theme/theme.ts` (colours only). Use tokens only: no hex colours or `text-white`/`bg-white` in components, except white text on blue or green fills, photo captions and the drawings in `src/landing/day`.
- 3D background (owner, 26 Dec 2026): `src/landing/day/scene3d.ts`, plain three.js in its own lazy chunk (`Scene.tsx` loads it; without WebGL the flat drawings marked `.flat-only` stay). The city stands on the lower edge of a `[data-ground]` block; the things of the programme and the podium steps fill `[data-prop="name"]` boxes. Everything on a site page runs from one loop (`ticker.ts`: scroll, cursor, scene, in this order); a separate loop makes 3D trail the text.
- Guide cursor: a dart that looks down, carries the time and goes down the page with the reader, past the right side of the text; on the way back up it turns round (owner). Stops are elements with `data-guide`, `data-time="11:30"` sets the clock. The thin frame around a stop fades in by itself; the cursor never draws it.
- Texts on the site: plain and concrete, as a person would say it. No slogans built on contrasts, no "your turn", no metaphors about light (owner: less AI-like).
- Header: a solid panel, always on screen, with every tab visible at every width (owner).
- Logo: white shield with the logo-blue mark (`--color-logo`) on a blue rounded tile, like `Logo.jpg` (traced paths live in `src/components/Logo.tsx`).
- Fonts: Onest for all text and headings (`font-display`, `font-body`). Press Start 2P (`font-pixel`) only for countdown digits. (Rubik Glitch is no longer loaded.) Heading base styles sit in `@layer base` so these utilities win.
- No glow shadows, blurred blobs, dotted grids or gradient text. Radius scale: controls `rounded-lg`, cards `rounded-xl`, modals `rounded-2xl`, tags `rounded-md`, avatars `rounded-full`.
- Sentence case, no all-caps labels, no arrows in button text. Text at least 12px, tap targets at least 44px on phones.
- Respect `prefers-reduced-motion`. Keep everything usable at 375px with no horizontal scroll (bottom tab bar on phones).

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

