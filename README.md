# Lumora

The site of Lumora, one-day IT case competitions for students in Uzbekistan: https://lumorahackathon.uz

- Public site: home, all competitions with their programme and results, about, partners, contacts.
- Account: team registration, QR pass, project links, profile. Sign-in with Telegram or Google.
- Admin: events, teams, check-in, judging, results, users.

Uzbek, Russian and English; texts live in `src/i18n/dict`. The backend is Supabase (`src/api`, `supabase/`). How the code is laid out, the design and the working rules: `CLAUDE.md`.

## Run locally

```
npm install
npm run dev
```

`npm run build` type-checks and builds into `dist`. Every push to `main` publishes the site.
