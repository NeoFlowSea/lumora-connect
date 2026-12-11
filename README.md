# Lumora Connect

The talent network of Lumora IT case competitions in Uzbekistan. Students and young tech talent find internships, programs and jobs; companies find verified talent. A mutual right swipe is a match and opens a chat.

This is a front-end preview hosted on GitHub Pages. The "backend" is a mock API that runs in the visitor's browser (`src/api`) and saves to localStorage, so every visitor has their own copy of the data and nothing is shared between people. A real backend (for example Supabase) can replace `src/api/index.ts` behind the same function signatures.

The interface is in Uzbek, Russian and English (switch in the header). Dictionaries live in `src/i18n/dict/<area>.ts`.

The preview has no mail server. Password reset and email confirmation letters land in a "Preview mailbox" shown on the reset and confirmation screens, so the links can be tested.

## Real data and sample data

- Real: Lumora's numbers, team, partners, judges, the 15 past rounds, 6 winning projects and the event photos (`src/content/lumora.ts`, `public/photos`), collected from the previous Lumora site and the Lumora Telegram channel.
- Samples: the demo logins and the sample data file (`src/api/seed.ts`) were removed on 11 Dec 2026. The `demo` flag is still in the data model, so anything marked `demo: true` is shown as "Demo profile" or "Sample".

## Account levels

1. Unverified: a short sign-up (name, email, password, track, city, consent). After the first sign-in a step-by-step onboarding fills the profile.
2. Verified: the required profile items are filled and one proof is added: a Lumora result (checked automatically), a university email, a GitHub profile, or admin review. Companies prove a work email on their website domain or ask for admin review, and also need admin approval before they can post and swipe.

## What is in the app

- Public: landing page, jobs search (`#/jobs`), job pages (`#/jobs/:id`), company pages (`#/company/:id`), privacy and terms.
- Talent: swipe companies, matches and chat, jobs and applications with cover notes, questions and CV, hackathon registration, profile with education, languages, experience, projects, CV, badges and verification.
- Company: swipe talent, dashboard with detailed postings and applicants, chat, company profile.
- Admin (loaded only for admins): overview, verification queue, company approvals, users, event editor, teams and results, posting moderation, audit log.
- Passwords are stored as salted, iterated SHA-256 hashes in the mock. A real backend must hash on the server with bcrypt or argon2.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5173.

## Publishing

`main` is published at the site root. Every `design/<name>` branch is published next to it at `/<name>/` by `.github/workflows/deploy.yml`; pushing such a branch re-runs the deploy through `preview-trigger.yml`.
