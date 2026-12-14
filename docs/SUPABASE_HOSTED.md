# Hosted Supabase (khatinews.com)

**Project ref:** `xbadshfnetqzpvdavaef`  
**Dashboard:** https://supabase.com/dashboard/project/xbadshfnetqzpvdavaef

**Default architecture:** news and auth live in the **same Supabase Postgres**. See **`docs/DATABASE.md`** for pooler URL and backend `.env`.

This dashboard project also holds auth, Pro billing, dossiers, and user activity (`story_follows`, `story_read_events`, `article_click_events`).

## 1. Apply pending migrations

### Option A — Supabase CLI

```bash
npm i -g supabase   # or brew install supabase/tap/supabase
cd supabase
supabase login
supabase link --project-ref xbadshfnetqzpvdavaef
supabase db push
```

### Option B — SQL Editor

Open **SQL → New query** in the dashboard and run the contents of:

- `supabase/migrations/20251112190000_user_story_activity.sql` (if not already applied)
- `supabase/migrations/20251201120000_lock_news_tables_postgrest.sql` (after news tables exist — locks PostgREST off `articles`, `clusters`, etc.)
- Any earlier files from `supabase/migrations/` that this project has never run

## 2. Frontend env

In `frontend/.env.local` (Settings → API in the dashboard):

```env
NEXT_PUBLIC_SUPABASE_URL=https://xbadshfnetqzpvdavaef.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key from dashboard>
```

Server routes that need admin or billing writes also need `SUPABASE_SERVICE_ROLE_KEY` (never `NEXT_PUBLIC_*`).

## 3. What syncs automatically

When Supabase is configured and the user is signed in:

- **Follow story** → `story_follows`
- **Open story detail** → `story_read_events`
- **Outbound article click** (with tracking pref on) → `article_click_events`

Local storage is still updated first; server writes are best-effort in the background. On load, `StoryActivityHydrator` merges server follows into localStorage.

## 4. News tables (same database)

Point `backend/.env` at the Supabase **transaction pooler** (`DATABASE_POOLER_URL`, `DATABASE_POOL_MODE=pgbouncer`). Start the API or run ingest — `backend/migrations/*.sql` (including `009_comprehensive_storage.sql`) apply on that same Supabase database.

## 5. Keep the database active (pause emails)

Free-tier Supabase projects can pause after a week without activity. **Automatic RSS ingest once per day** touches Postgres and avoids that email.

1. **Production (Vercel + hosted API)** — `frontend/vercel.json` schedules **`GET /api/cron/ingest`** daily (~midnight Bangladesh, `0 18 * * *` UTC). In the Vercel project, set server env: **`CRON_SECRET`** (random string) and **`INGEST_API_KEY`** (must match the backend), plus **`API_URL`** pointing at your FastAPI origin.
2. **Docker / always-on workers** — `npm run stack:up:supabase` with the **beat** service and `INGEST_SCHEDULER_ENABLED=true`. Default interval is **24 hours** (`ingest_interval_minutes` = 1440 in `app_settings`; change in admin → RSS ingest → pull frequency).

After deploy, confirm in admin **Recent ingest runs** that an automatic or cron-triggered pull completes at least once per day.
