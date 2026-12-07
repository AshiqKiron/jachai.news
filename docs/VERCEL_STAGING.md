# Vercel staging (public feedback URL)

Deploy the **Next.js frontend** to Vercel so reviewers can use a stable HTTPS link. Pair it with a **staging API** (same Postgres/Redis shape as production) when you need live clusters—not demo fallback.

## What you get

| Layer | Vercel | Notes |
|--------|--------|--------|
| **Frontend** | Yes — `frontend/` as Root Directory | Rewrites `/api/v1/*` to `API_URL` (server env) |
| **FastAPI + Celery** | No | Host separately (Fly.io, Railway, Render, `docker/Dockerfile`, etc.) |
| **Supabase** | Same project or a staging project | Auth + optional shared/staging DB |

Use a **separate Vercel project** from production so `staging.khatinews.com` (or `*.vercel.app`) does not replace `khatinews.com`. Add `X-Robots-Tag: noindex` on the staging domain in Vercel **Headers** if you want to keep it off Google.

## One-time setup

### 1. Import the repo

1. [vercel.com/new](https://vercel.com/new) → import **GitHub** repo `AshiqKiron/jachai.news` (or your fork).
2. **Root Directory**: `frontend` (required — monorepo).
3. Framework: **Next.js** (auto-detected).
4. **Production Branch**: `main`, or a dedicated `staging` branch if you want previews off `main` only.

### 2. Environment variables

Set these in **Project → Settings → Environment Variables**. Apply to **Production** (and **Preview** if you want branch previews wired the same).

| Variable | Staging value | Required |
|----------|---------------|----------|
| `NEXT_PUBLIC_API_URL` | `/api/v1` | Yes |
| `API_URL` | `https://<your-staging-api-host>/api/v1` | Yes for live news (SSR + rewrites) |
| `NEXT_PUBLIC_SITE_URL` | `https://<your-vercel-domain>` | Recommended (OG URLs, canonicals) |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | If testing sign-in / Pro |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key | If testing auth |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | `staging` | Optional |
| `NEXT_PUBLIC_MOCK_PRO` | `true` | Optional — unlock Pro UI without billing |

**Do not** set `ADMIN_HOST` / `NEXT_PUBLIC_ADMIN_HOST` on staging unless you configure DNS for `admin.<staging-domain>`. Without them, **`/admin` works on the same Vercel host** (preview-friendly).

Server-only (admin ingest on staging — lock down before sharing widely):

- `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `ADMIN_API_KEY`, `INGEST_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` as needed.

Copy the full list from `frontend/.env.example`.

### 3. Staging API (live data)

Minimal path:

1. Deploy `docker/Dockerfile` (or `docker/docker-compose.supabase.yml` stack) with `DATABASE_POOLER_URL`, `REDIS_URL`, and secrets from `backend/.env.example`.
2. Point Vercel `API_URL` at that host’s `/api/v1`.
3. Run ingest once: `POST /api/v1/ingest` with `X-Ingest-Key` if `INGEST_API_KEY` is set.
4. Smoke: open `https://<vercel-host>/backend-health` (proxies to API `GET /health`).

Without `API_URL`, the site still **builds and runs** but story feeds fall back to **demo data** (`ApiDegradedBanner`).

### 4. Deploy

- **Git push** to the production branch → Vercel auto-builds.
- Or CLI from repo root:

```bash
cd frontend
npx vercel@latest login
npx vercel@latest link          # first time: pick team, link project
npx vercel@latest --prod          # production deployment for linked branch
```

### 5. Shareable URL

- Default: `https://<project>.vercel.app`
- **Settings → Domains** → add `staging.khatinews.com` (CNAME to `cname.vercel-dns.com`) for a branded link.

## Checklist before sharing

- [ ] `npm run build:frontend` passes locally
- [ ] `/` loads stories (live or demo — banner should match reality)
- [ ] `/story/<slug>` and `/verify` open
- [ ] `/backend-health` returns OK when API is configured
- [ ] Supabase **Redirect URLs** include `https://<vercel-host>/auth/callback` if using auth

## Production vs staging

Keep a **separate Vercel project** (e.g. `khatinews` prod vs `khatinews-staging`) so env vars and domains do not overlap. Promote using `docs/DEPLOYMENT.md` (migrations → API → workers → frontend).

## CLI reference

| Command | Purpose |
|---------|---------|
| `npx vercel@latest` | Preview deployment |
| `npx vercel@latest --prod` | Production deployment for linked project |
| `npx vercel@latest env pull .env.local` | Download team env for local parity |

Secrets stay in Vercel — never commit `.env.local` or production keys.