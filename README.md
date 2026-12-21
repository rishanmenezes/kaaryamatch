# KaaryaMatch

**Find the opportunities that match your career.**

KaaryaMatch is an India-focused job discovery and hiring intelligence platform covering government and PSU recruitment, private-sector roles, fresher and experienced hiring, internships, apprenticeships, graduate programmes, off-campus drives, and walk-in interviews — with no mandatory candidate registration.

## Tech Stack

- **Framework:** Next.js 16 (App Router) & React 19
- **Language:** TypeScript
- **Styling & UI:** Tailwind CSS v4 & Radix UI
- **Backend & Auth:** Supabase PostgreSQL (RLS) & Supabase Auth (private admin CMS with TOTP/AAL2 MFA)
- **Validation:** Zod
- **Deployment:** Netlify (`@netlify/plugin-nextjs`)

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

### Local Live Preview
Without Supabase credentials, set `DATA_MODE=live` to populate listings from
verified public employer ATS boards. No fictional records are used.

## Production Build

```bash
npm run lint
npm run typecheck
npm run build
```

## Required Environment Variables

Configure values in `.env.local` (local) or Netlify Site Environment Variables (production). Never commit real secret values.

- `NEXT_PUBLIC_SITE_URL` (production: `https://kaaryamatch.netlify.app`)
- `DATA_MODE` (`supabase` for the CMS database, `live` for public employer boards, or `empty`)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `ADMIN_AUTH_ENABLED` (`true` to enable private `/admin` sign-in)
- `ADMIN_EMAIL_ALLOWLIST` (server-only comma-separated admin email allowlist)

Optional server-only integrations remain safely inactive unless configured: `SUPABASE_SERVICE_ROLE_KEY`, `AI_EXTRACTION_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `JOOBLE_API_KEY`, `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `SMARTRECRUITERS_API_KEY`, `INTEGRATION_CRON_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `EMAIL_TOKEN_PEPPER`, `NOTIFICATION_CRON_SECRET`.

## Deployment

Hosted on Netlify (`https://kaaryamatch.netlify.app`) using the Next.js runtime configured in `netlify.toml`. Do not use static export; SSR, API routes, Server Actions, proxy auth, and dynamic `robots.txt` / `sitemap.xml` require the server runtime.

## Database Migrations

SQL schema migrations and Row Level Security policies are maintained under `supabase/migrations/`.
