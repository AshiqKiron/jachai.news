# Cursor rules for khatinews.com

Cursor loads project context from the repo root **`.cursorrules`** file and from **`.cursor/rules/*.mdc`**. Keep these in sync when you add APIs, env vars, admin flows, or product-facing behavior so agents do not rely on stale patterns.

## File map

| File | When it applies |
|------|------------------|
| [`.cursorrules`](../.cursorrules) | Always — short architecture, conventions, vocabulary |
| [`.cursor/rules/khatinews.mdc`](../.cursor/rules/khatinews.mdc) | Always (`alwaysApply: true`) — full product context, data flows, admin, monitoring |
| [`.cursor/rules/backend.mdc`](../.cursor/rules/backend.mdc) | Editing `backend/**/*.py` — routes, services, migrations, Celery, verification |
| [`.cursor/rules/frontend.mdc`](../.cursor/rules/frontend.mdc) | Editing `frontend/**/*.{ts,tsx}` — App Router, lib helpers, Pro gating, admin proxies |
| [`.cursor/rules/supabase.mdc`](../.cursor/rules/supabase.mdc) | Editing `supabase/**` — auth, RLS, subscriptions, type generation |
| [`.cursor/rules/chrome-extension.mdc`](../.cursor/rules/chrome-extension.mdc) | Editing `chrome-extension/**` — Prothom Alo feed collector (JSON export → admin file ingest) |

### Ops & agent docs (repo root `docs/`)

| File | When agents should read it |
|------|---------------------------|
| [`DATABASE.md`](DATABASE.md) | Pooler URL, `DATABASE_POOLER_URL`, local vs hosted Postgres, `setup:supabase` |
| [`SUPABASE_HOSTED.md`](SUPABASE_HOSTED.md) | Hosted Supabase as the only news DB (`stack:up:supabase`) |
| [`DEPLOYMENT.md`](DEPLOYMENT.md) | Production ship order, migrations, PWA chunk reload, rollback, smoke checks |
| **`CURSOR_RULES.md`** (this file) | Maintainer map from product areas → `.mdc` files; update when rules or features move |

Scoped rules use YAML frontmatter (`description`, `globs`, `alwaysApply`). See Cursor’s rule format in the create-rule skill or [Cursor docs](https://docs.cursor.com/context/rules).

The always-on file is **`khatinews.mdc`**. Earlier names were **`shorup-news.mdc`** and **`jachai-news.mdc`** — do not reintroduce those filenames.

### Authoring new rules

- Keep **`.cursorrules`** to architecture bullets and vocabulary agents need on every task; put file paths, route lists, and component inventories in **`.mdc`** files.
- Add a new scoped rule only when a tree needs conventions that would bloat an existing file (e.g. a new top-level package). Register it in the **File map** table above.
- After renaming or splitting rules, grep the repo for old filenames (`jachai-news`, stale component names) so docs and `.cursorrules` stay aligned.
- Rule content may exceed the generic “short rule” guidance — this repo intentionally keeps detailed inventories in `frontend.mdc` / `backend.mdc`; still avoid duplicating the same API list in both `.cursorrules` and an `.mdc` file.
- When adding **`frontend/src/lib/*.ts`** helpers or **`app/api/me/*`** (or similar session routes), list them in **`frontend.mdc`** and add a row below if the feature is product-facing.
- When adding or renaming files under **`docs/`** that agents rely on, update the **Ops & agent docs** table above and the **`khatinews.mdc`** repo layout row for that path.

### Out-of-scope session topics (do not mix into khatinews work)

Keep the same boundaries in **`.cursorrules`** and **`khatinews.mdc`** (`## Out of scope (agents)`):

| Topic | Agent behavior |
|------|----------------|
| **RedirHub** (redirhub.com, WordPress plugin, redirect SaaS, unrelated assignments) | Not this repository. Do not apply RedirHub transcripts or call context to khatinews unless the user repeats an explicit off-repo request in the current chat. |
| **Free AI video / voice-chat digressions** (third-party video SaaS, short **GenerateVideo** clips, tool roundups) | Not khatinews product work. No web research or long comparisons unless the user clearly wants general advice **and** states it is off-repo. Default to this codebase. |

Voice and video sessions can reuse the same Cursor project folder; rules exist so agents **ignore stale carry-over** from those side topics unless the user asks again in text.

## Product areas → where to document

| Area | Update these |
|------|----------------|
| Home landing (`app/page.tsx`) | `frontend.mdc` — Bangla hero + subcopy; **`HeaderBanglaDate`** under hero (optional **`className`**); **`HomeStoryGridClient`** (**`HomeTopicFilter`**, demo slice then **`/api/feed/top`**); **`HomeArchiveLink`** / **`HomeStoriesSectionTitle`** → `/browse`. Nav: **`AuthNav`** / **`MobileNav`** (header tagline is EN — see **`SiteHeader`**) |
| Site chrome (`SiteHeader`, theme) | `frontend.mdc` — logo + EN tagline (“This country deserves…”), **`ThemeToggle`**, **`AuthNav`** (signed-in menu: **Profile**, Blindspot, Browse, Rumors, **Verify**, Bias — not duplicated in **`SiteHeader`** links); dark palette + sky **`--color-accent`** in **`globals.css`** (soft charcoal **`ink-*`**, brighter zinc text overrides) |
| Home / story hydration (ETag, client cache) | `khatinews.mdc` data flows, `frontend.mdc` — **`client-story-cache.ts`** (v5 key `shorup:top-stories:v5`, migrates v2), **`client-story-hydrate.ts`**, **`mergeStoryLists`**, ETag routes **`/api/feed/top`** + **`/api/story/[slug]`** |
| Bengali headlines (mixed script, cache repair) | `frontend.mdc` — **`mixed-script-text.ts`**, **`stories.ts`** **`deriveTitleBn`** / **`finalizeStory`**; **`client-story-hydrate`** falls back to demo **`titleBn`** when cache is bad. **`storySubtitle`** hides the Latin story title once Bangla exists |
| Home topic chips | `frontend.mdc` — **`story-topics.ts`** (`HOME_STORY_TOPICS`, **`topicIdForStory`**, **`topicMetaForStory`**, **`storyMatchesTopic`**, **`visibleTopicIdsForStories`**); ids news … opinion (aligned with **`article_enrichment.py`** **`TOPIC_KEYWORDS`**); maps `Story.category` / `categoryBn` — not subscription matrix categories |
| Paginated home & browse feeds | `frontend.mdc` — **`FEED_PAGE_SIZE`** / **`HOME_TOP_STORIES_LIMIT`** in **`subscription-features.ts`**; **`feed-page.ts`**; **`HomeStoryGridClient`** + **`LoadMoreButton`** → **`/api/feed/top?limit&offset`**; **`/browse`** **`BrowseClustersSection`** / **`BrowseArticlesSection`** + **`/api/feed/articles`**; backend **`GET /clusters`** `limit`/`offset` (**`010_clusters_created_at_idx.sql`**) |
| Faster RSS pull (ETag, polite fetch) | `khatinews.mdc` RSS section, `backend.mdc` — **`feed_pull_cache`** model + **`011_feed_pull_cache.sql`**, **`feed_polite_fetch.py`**, **`rss_parser.fetch_feed`** conditional GET + **304** skip; **`ClusterMatchIndex`** + skip unchanged article URLs in **`rss_ingestion.py`**; tests **`test_feed_ingest_speed.py`** |
| Admin async ingest progress | `frontend.mdc` — **`AdminIngestPanel`**, **`AdminIngestRunStatus`**, **`ingest-progress.ts`**, **`GET /api/admin/ingest/jobs/[jobId]`**; `backend.mdc` **`GET /api/v1/ingest/jobs/{job_id}`** + **`ingest_response.py`** |
| Docker Compose under `docker/` | `khatinews.mdc` repo layout, `backend.mdc` / `supabase.mdc`, **`docs/DATABASE.md`** / **`DEPLOYMENT.md`** — **`docker/docker-compose.yml`**, **`docker-compose.supabase.yml`**, **`docker/Dockerfile`**; root **`npm run stack:*`** |
| Anti-clickbait summary (RSS, no AI) | `khatinews.mdc` vocabulary, `frontend.mdc` (**`anti-clickbait-summary.ts`**, **`AntiClickbaitSummaryPanel`**, wired in **`applySourceDerivedSummaries`** / **`Story.summaryBullets`**) — matrix row **`anti_clickbait_summary`** is **free: yes** (not in **`PRO_ONLY_FEATURE_IDS`**) |
| Follow story (Pro) | `khatinews.mdc` Pro matrix, `frontend.mdc` + `supabase.mdc` — **`followed-stories.ts`** v2 localStorage (**`shorup_followed_stories_v2`**) + **`FOLLOWED_STORIES_CHANGED_EVENT`**; signed-in mirror via **`story-activity-sync.ts`** → **`story_follows`**; **`StoryActivityHydrator`** in **`layout.tsx`** merges server follows on sign-in; **`StoryFollowButton`**, **`ProfileSavedNewsSection`**, **`GET /api/me/pro`**, **`PaywallModal`** `featureId="follow_story"` — home grid + story detail + profile; not **`/browse`** or **`/blindspot`** cards |
| User story activity (Supabase) | `supabase.mdc` migration **`20251112190000_user_story_activity.sql`** — **`story_follows`**, **`story_read_events`**, **`article_click_events`** (RLS: own-row read/insert; follows also delete). `frontend.mdc` — **`story-activity-sync.ts`** (**`syncStoryFollowToServer`**, **`syncStoryReadToServer`**, **`syncArticleClickToServer`**, **`hydrateFollowedStoriesFromServer`**); localStorage stays the fast path for profile UI; server writes are fire-and-forget when signed in. Types in **`database.types.ts`** |
| Profile / My News Bias (`/profile`) | `khatinews.mdc` vocabulary, `frontend.mdc` — **`reading-history.ts`** (local bias aggregates + optional **`syncStoryReadToServer`** / **`syncArticleClickToServer`**), **`track-article-clicks-pref.ts`**, **`MyNewsBiasDashboard`**, **`components/profile/*`**; **`recordStoryRead`** / optional **`recordArticleClick`**; Mine vs Demo tab. **`saved_dossiers`** / full server dossier sync still not wired |
| Follow topics & people (Pro on profile) | `frontend.mdc` — **`followed-topics.ts`**, **`follow-people.ts`**, **`ProfileFollowSection`** + **`PaywallModal`** `featureId="custom_topic_radar_alerts"` |
| Media ownership on articles | `khatinews.mdc`, `backend.mdc` (seed **`owner_name`** / **`owner_url`**, optional **`parent_name`** / **`parent_url`**, migration **`006_sources_ownership.sql`**; cluster detail returns them), `frontend.mdc` — **`mediaOwnershipFromLinks`** prefers the API payload, **`lookupMediaOwnership`** in **`source-media-ownership.ts`** is the fallback; **`coverage.ts`** **`mediaOwnership`**, **`SourceOwnershipLine`** on story coverage/compare UI |
| Shared ownership on a story | `khatinews.mdc` vocabulary, `frontend.mdc` — **`shared-ownership.ts`** **`analyzeSharedOwnership`**, **`SharedOwnershipReveal`** on **`StoryDetailPanel`** only when **`pickSharpestRevealKind`** picks ownership (free count, Pro names, **`PaywallModal`** `featureId="story_shared_ownership_alerts"`). The page shows one reveal; ownership wins a tie |
| Unnamed source on a story | `khatinews.mdc` vocabulary, `frontend.mdc` — **`unnamed-source.ts`** **`analyzeUnnamedSource`** (সূত্র, নাম প্রকাশে অনিচ্ছুক, সংশ্লিষ্ট, sources say), **`UnnamedSourceReveal`** only when **`pickSharpestRevealKind`** picks it (free count, Pro sees who hid the name and who printed one, **`PaywallModal`** `featureId="story_unnamed_source"`) |
| First headline + frozen share preview | `khatinews.mdc` vocabulary, `backend.mdc` — **`article_titles`**, **`article_titles.py`**, **`social_preview.py`**, migrations **`007_article_titles.sql`** / **`008_article_social_preview.sql`**, ingest freeze path; `frontend.mdc` — **`first-headline.ts`**, **`FirstHeadlineCard.tsx`** (`FirstHeadlineCards`), demo slug **`first-headline-greptar`**; matrix **`first_headline`** on **`/pro`** (`FeatureMatrixTable`); **`PaywallModal`** `featureId="first_headline"` for the frozen social card |
| Taken-down vault | `khatinews.mdc` vocabulary, `frontend.mdc` — **`taken-down.ts`**, **`TakenDownVault`** above the headline (free: removed at 6:40pm; Pro: original headline and text). Demo **`desk-pulled-the-page`** pinned on home. **`PaywallModal`** `featureId="story_taken_down_vault"` |
| Line under the headline | `khatinews.mdc` vocabulary, `frontend.mdc` — **`walkback-line.ts`** **`pickClusterWalkback`** (তবে, অন্যদিকে, নাম প্রকাশে অনিচ্ছুক একটি সূত্র). **`WalkbackPin`** above the headline for everyone. Pro share card uses that sentence (`story_walkback_line` on `/pro`: free yes, Pro yes) |
| Client Pro session route | `frontend.mdc` — **`subscription-access.ts`** **`getProAccessState()`** / **`hasProAccess()`**; route **`GET /api/me/pro`** returns **`{ isPro, userId }`** only (also **`displayName`** on **`/profile`** from the same helper server-side). Add rows here when introducing other **`app/api/me/*`** gates |
| Browse, rumors, bias listings | `frontend.mdc` — **`/browse`** (SSR + **`BrowseClustersSection`** / **`BrowseArticlesSection`**, load-more — see paginated feeds row), **`/rumors`** (**`getRumorsFeed`**), **`/bias`** (**`getBiasSources`** / **`fetchBiasOverviewFeed`**); **`StoryFeedCard`** without follow props; **`ApiDegradedBanner`** when demo fallback |
| Admin hostname & middleware | `frontend.mdc` — **`admin-host.ts`**, **`middleware.ts`** (production **`admin.khatinews.com`** rewrites; main-site **`/admin`** → admin host; Supabase session refresh; legacy or Supabase admin gate except login/register) |
| Production release & PWA chunks | **`DEPLOYMENT.md`**, `frontend.mdc` resilience — deploy order (migrations → API/workers → frontend), smoke checks, **`chunk-load-error.ts`** + **`reloadOnceOnChunkError`** in **`error.tsx`** / **`global-error.tsx`**; dev stale SW unregister in **`layout.tsx`**; do not commit generated **`sw.js`** / **`workbox-*`** |
| Optional monitoring | `khatinews.mdc` Monitoring, `backend.mdc` / `frontend.mdc` — Sentry (`SENTRY_DSN`, **`NEXT_PUBLIC_SENTRY_*`**); ingest **`ops_alerts.py`** (Healthchecks.io, Telegram). Document new env in **`.env.example`** only — never commit secrets |
| **`StoryFeedCard`** (shared feed UI) | `frontend.mdc` — **`variant="home"`** vs default (both show the Bangla story title; home is compact meta + a 2-line summary; browse/blindspot add bullets + teasers). **`storySubtitle`** hides a Latin story title once Bangla exists. Article headlines stay in the original language. **`topicMetaForStory`**; optional follow when parent passes callbacks (**`/browse`**, **`/blindspot`** omit follow) |
| Bengali typography & dates | `frontend.mdc` — **`font-bengali`**, **`.story-title-bn`**, **`.page-hero-title`**; **`bangla-date.ts`** + **`HeaderBanglaDate`** (home hero, not sticky header); **`globals.css`** theme tokens + **`.bg-accent`** control colors |
| Blindspot detection + `/blindspot` feed | `khatinews.mdc` vocabulary, `frontend.mdc` (`blindspot.ts`, **`BlindspotBanner`** compact on cards + full on detail, `getBlindspotStories`) |
| RSS **`image_url`** on articles | `backend.mdc` (`rss_parser`, migration **`004_articles_image_url.sql`**), `frontend.mdc` (`ArticleImage`, `article-image-url.ts`) |
| Perspective / coverage bars | `khatinews.mdc` vocabulary, `frontend.mdc` — **`coverageSpectrumModeForStory`** (`story-topics.ts`): politics uses **`perspectives.ts`** (for government → against government → neutral → international); other topics use **`reporting-spectrum.ts`** (`reportingToneForArticle`: Clickbait → Mixed → Factual → Rumor) on **`CoverageBar`**, **`StoryArticleFeed`**, and story detail groups. Also **`source-perspective.ts`**, **`coverage.ts`**, **`HeadlineClashTriptych`**, **`coverageStats`** |
| Story detail tabs (Coverage / Compare / Perspectives) | `frontend.mdc` (`StoryTabs`, **`StoryArticleFeed`**, **`HeadlinesByPerspective`**) |
| Partiality (missing perspective buckets) | `khatinews.mdc` vocabulary, `frontend.mdc` (`partiality.ts`, **`PartialityBanner`**, **`StoryPartialityTeaser`**) — distinct from **blindspot** |
| Story detail meta bar (published / topic / share) | `frontend.mdc` — **`StoryDetailMetaBar`** after **`FirstHeadlineCards`** in **`StoryDetailPanel`** (published + updated via **`storyPublishedIso`** / **`coverageStats`**, topic chip → **`/?topic=`**, compact follow + **`StoryShareBar`** **`variant="detail"`**) |
| Coverage summary card above tabs | `frontend.mdc` — **`StoryCoverageBlock`** (`#coverage-details`: **`CoverageBar`** + **`StoryCoverageDetails`** **`density="compact"`**); tabs stay in **`StoryTabs`** |
| RSS excerpt digests (no ingest AI summary) | `khatinews.mdc` RSS section, `backend.mdc` (**`maybe_refresh_cluster_summary`** no-op), `frontend.mdc` (**`source-digest.ts`**, **`SourceDigestPanel`**) |
| Story share, embed, report + Open Graph | `frontend.mdc` — **`story-share.ts`** + **`story-share-card.ts`** (`pickSharpestRevealKind`, free count card, Pro names/quotes, khatinews mark); **`StoryShareBar`** sends **`GET /api/story/[slug]/share-card`** on every social button when the browser can share a file, otherwise that network’s link; copy-link stays a URL; **`opengraph-image.tsx`** is the public 1080 square card (Noto Sans Bengali in **`frontend/assets/fonts/`**); root **`layout.tsx`** **`metadataBase`**; `frontend/.env.example` (`NEXT_PUBLIC_REPORT_ISSUES_*`, **`NEXT_PUBLIC_SITE_URL`**) |
| Story slug resolution (SSR + API + OG) | `frontend.mdc` — **`resolveStoryBySlug`** (`unstable_cache` for RSC/metadata) vs **`resolveStoryBySlugDirect`** (route handlers, OG image — no cache request context) |
| Pro vs free (news open; Pro gates e.g. follow story) | `khatinews.mdc`, `frontend.mdc`, `supabase.mdc` (`SUBSCRIPTION_FEATURE_MATRIX`, **`PRO_TIER_TAGLINE`**, **`PRO_ONLY_FEATURE_IDS`**: **`follow_story`**, **`track_article_clicks`**, **`story_shared_ownership_alerts`**, **`story_unnamed_source`**, **`story_taken_down_vault`**, **`first_headline`**, **`custom_topic_radar_alerts`**; **`subscription-plans.ts`** ৳15/24h day pass, ৳49/mo, ৳399/yr; **`getYearlyPlanSavings`** on **`/pro`** + **`PaywallModal`** (a11y dialog; defers checkout on `/pro`; lists day pass); Supabase **`subscription_plan`** includes **`day`** via **`20251112031500_subscription_plan_day_pass.sql`**; **`SignInForm`** → `/pro`; `/rumors` route stays — not every matrix row maps 1:1 to a page) |
| Cross-lingual story match | `khatinews.mdc` vocabulary **Story language**, `backend.mdc` — one combined feed. Story title is Bangla when a Bangla headline exists; each outlet headline stays as published; English-only clusters keep the English title. No Bangla/English feed switch and no translation of every title. **`story_match.py`** **`cross_lingual_score`** / **`prefer_bangla_title`**; **`headline_match_score`** is the max of title Jaccard and that score (threshold ~0.42, 72h). **`merge_cross_language_clusters`** joins recent clusters that language had split. Tests: **`backend/tests/test_story_match.py`** |
| Bangladesh RSS seed (one outlet, many feeds) | `khatinews.mdc` RSS section, `backend.mdc` (**`bd_sources_seed.py`**, **`additional_feed_urls`**, **`owner_name`** / **`owner_url`**, optional parent, **`feed_urls_for_source`**, **`fetch_feed_items`** redirects + browser UA), `frontend.mdc` (**`SEED_SOURCE_NAMES`** lockstep with seed `name`s; **`INTERNATIONAL_SOURCE_NAMES`** in **`source-perspective.ts`**) — Google News search RSS when the native feed is not pullable. Jugantor, Risingbd, and Weekly Blitz stay in the seed with **`ingest_mode` `file`** (ownership stored; scheduled pull skips them). Jagonews24 section feeds stay off the pull list |
| Admin RSS + ingest | `khatinews.mdc` admin section, `backend.mdc` / `frontend.mdc` API lists (full ingest, schedule, **per-source** `POST .../admin/sources/{id}/ingest` pulls every URL from **`feed_urls_for_source`**) |
| Source **file** ingest (`ingest_mode`) | `khatinews.mdc` RSS + admin, `backend.mdc` (**`source_ingest_mode`**, **`feed_file_import`**, migration **`005_sources_ingest_mode.sql`**), `frontend.mdc` (**`AdminSourcesPanel`**, **`admin-input.ts`** **`FILE_IMPORT_PLACEHOLDER_HOST`**, **`importAdminSourceFile`**, **`postAdminFormRoute`**, **`PATCH /api/admin/sources/[id]`**, **`POST .../import`**) — scheduled RSS + **Pull now** skip **`ingest_mode=file`** or placeholder `import.shorup.local` URLs |
| Prothom Alo feed collector (Chrome) | `chrome-extension.mdc`, upstream **`chrome-extension/prothomalo-feed-collector/README.md`** — Prothom Alo sections, bundled **`lib/bd-sources.js`** (opt-out via **`isFeedEnabled`**), and extra RSS URLs → Downloads JSON; upload in admin **file** mode. Collector catalog is wider than the server seed |
| Verification pipeline | `khatinews.mdc`, `backend.mdc`, `frontend.mdc` (`verifications.ts`, `/verify`, `/verify/[slug]`, `/verify/database`); discoverability via **`AuthNav`** signed-in menu — not primary **`SiteHeader`** links |
| Supabase auth / Pro / activity | `supabase.mdc`, `frontend.mdc` auth + **`story-activity-sync.ts`** + `database.types.ts` |
| Hosted Supabase + pooler env | `docs/DATABASE.md`, **`docs/SUPABASE_HOSTED.md`**, **`backend/.env.supabase.example`**, root **`setup:supabase`** (`scripts/setup-supabase-env.mjs`); `khatinews.mdc` repo layout + **`supabase.mdc`** — **`DATABASE_POOLER_URL`**, **`DATABASE_POOL_MODE=pgbouncer`**, **`stack:up:supabase`** |
| Ingest enrichment + storage (`009`) | `backend.mdc` — **`article_enrichment.py`**, **`article_excerpts.py`**, **`cluster_events.py`**, migration **`009_comprehensive_storage.sql`**; `khatinews.mdc` RSS section |
| Article availability / taken-down | `backend.mdc` — **`article_availability*.py`**, beat **`scheduled_availability_tick`** → **`articles.removed_at`**; ties to **`taken-down.ts`** / **`TakenDownVault`** row below |
| Verification job persistence | `backend.mdc` — **`verification_job_store.py`**, `verification_jobs` table; `khatinews.mdc` claim verification |
| Pro matrix tooltips | `frontend.mdc` — **`subscription-features.ts`** `tooltip` / `tooltipBn`, **`FeatureMatrixTable`** + **`InfoTooltip`** on **`/pro`** |

## What to update together

When you ship a feature, touch the layers that describe it:

1. **`.cursorrules`** — one-line bullets for architecture, conventions, or vocabulary if agents need them on every task.
2. **`khatinews.mdc`** — cross-cutting behavior (new public API, home/story data path, ingest scheduler, Pro matrix).
3. **`backend.mdc` / `frontend.mdc` / `supabase.mdc`** — file paths, function names, route handlers, env vars for that tree.
4. **`backend/.env.example` / `frontend/.env.example`** — any new configuration (rules should reference example files, never real secrets).
5. **`README.md`** — user-facing setup only; link here for agent-oriented detail.
6. **`docs/CURSOR_RULES.md`** — add or extend a row in **Product areas → where to document** when the feature is user-visible and agents need a map to the right `.mdc` file.
7. **`docs/DEPLOYMENT.md`** — when release order, migration steps, PWA/chunk behavior, or production smoke checks change (keep cross-links in **`khatinews.mdc`** repo layout table in sync).

## Conventions reflected in rules

- **Default:** one Supabase Postgres for news + auth/Pro (`docs/DATABASE.md`); API uses **`DATABASE_POOLER_URL`** when set (`backend/app/core/database_url.py`). Optional local Docker Postgres (`npm run stack:up`); hosted-only workers (`npm run stack:up:supabase`). Bootstrap env: **`npm run setup:supabase`**.
- **Reads** on the frontend may fall back to `demo-data.ts` with `ApiDegradedBanner`; **writes** (verify submit, admin, ingest) must surface real API errors.
- **Admin**: production host `admin.khatinews.com`; overview may use Supabase admin; sources/ingest/schedule/users proxies still need legacy `shorup_admin` where documented in `frontend.mdc`.
- **Home**: Bangla hero + **`HeaderBanglaDate`**; topic-filtered grid. **`SiteHeader`**: EN tagline under wordmark (Bangla date lives on `/` hero). **`MobileNav`**: Blindspot, Browse, Bias. **`AuthNav`**: Go Pro + menus.
- **Story detail** (`StoryDetailPanel`): **`TakenDownVault`** and **`WalkbackPin`** (plus optional **`WalkbackShareTeaser`**) above the Bangla **`h1`**; **`AntiClickbaitSummaryPanel`** under the title when bullets exist; **`FirstHeadlineCards`**; **`StoryDetailMetaBar`**; then at most one of **`SharedOwnershipReveal`** / **`UnnamedSourceReveal`** (**`pickSharpestRevealKind`** — ownership wins a tie); optional **`PartialityBanner`** / **`BlindspotBanner`**; **`StoryCoverageBlock`** then **`StoryTabs`**. Public OG is the free 1080 card (the count, or the khatinews mark). Each share button fetches **`GET /api/story/[slug]/share-card`** when the browser can share a file (a Pro session adds walk-back line, names, or quoted lines) and otherwise opens that network’s link. Copy-link stays a URL. Set **`NEXT_PUBLIC_SITE_URL`** in production so **`metadataBase`**, canonical URLs, and crawler images resolve correctly.
- **Dark UI**: prefer CSS variables in **`globals.css`** (`.dark` **`--color-ink-*`**, sky accent) over one-off monochrome zinc — existing `text-zinc-*` utilities get dark overrides there.
- **Pro gates (UI)**: ids in **`PRO_ONLY_FEATURE_IDS`** get **`PaywallModal`** — **`follow_story`** (follow/saved stories), **`track_article_clicks`**, **`story_shared_ownership_alerts`** (story page: free count, Pro owner names via **`SharedOwnershipReveal`**), **`story_unnamed_source`** (story page: free count, Pro sees who hid the name via **`UnnamedSourceReveal`**), **`story_taken_down_vault`** (removal line for everyone, original wording for Pro via **`TakenDownVault`**), **`first_headline`** (free both lines + clock; Pro frozen social preview via **`FirstHeadlineCards`**), **`custom_topic_radar_alerts`** (profile topic + people follows). Client checks **`GET /api/me/pro`** (not backend Postgres). Matrix rows like **`anti_clickbait_summary`** and **`story_walkback_line`** can show on **`/pro`** without being Pro-only.
- **Profile**: bias dashboard still reads **`reading-history.ts`** localStorage; signed-in users also append **`story_read_events`** / **`article_click_events`** via **`story-activity-sync.ts`** (best-effort). Full server dossiers (**`saved_dossiers`**) not wired yet. Article-click tracking is opt-in via **`TrackArticleClicksSetting`**.
- **Migrations**: backend SQL under `backend/migrations/` (e.g. pgvector, `sources.disabled`, `app_settings`, `articles.image_url`, **`sources.ingest_mode`**, **`006_sources_ownership.sql`**, **`007_article_titles.sql`**, **`008_article_social_preview.sql`**, **`009_comprehensive_storage.sql`**, **`010_clusters_created_at_idx.sql`**, **`011_feed_pull_cache.sql`**); Supabase SQL under `supabase/migrations/` (incl. **`subscription_plan` `day`**, **`20251112190000_user_story_activity.sql`**).
- **Story language**: Bangla and English papers stay in one story. Readers see a Bangla story title when any Bangla headline exists; each paper’s headline stays in its original language; English-only stories keep the English title. Do not add a language switch or translate every article title.
- **Clustering**: **`headline_match_score`** is title Jaccard or **`story_match.cross_lingual_score`** (a shared place or topic across Bangla and English). **`prefer_bangla_title`** replaces a Latin cluster title. **`merge_cross_language_clusters`** joins recent clusters that language had split. Keep entity aliases in **`story_match.py`** and **`backend/tests/test_story_match.py`**.
- **RSS seed**: one `Source` per outlet. Section feeds live in **`additional_feed_urls`** and are pulled with the primary URL; they are not separate source rows. **`SEED_SOURCE_NAMES`** must stay identical to **`BD_SOURCE_SEED`** names. Jugantor, Risingbd, and Weekly Blitz stay in the seed with **`ingest_mode` `file`** so ownership is stored while live pull is skipped. Jagonews24 section feeds stay off the pull list.
- **Coverage spectrum**: politics uses the government axis in **`perspectives.ts`**. Other topics use **`reporting-spectrum.ts`** (Clickbait → Mixed → Factual → Rumor). **`coverageSpectrumModeForStory`** in **`story-topics.ts`** picks the mode.
- **File ingest**: admin can create sources in **`file`** mode, upload `.json` / `.rss` / `.xml` / `.csv` (≤15 MB), then **`PATCH`** live **`feed_url`** to switch to **`rss`** pulls; articles persist across the switch.
- **Build artifacts**: do not commit `frontend/tsconfig.tsbuildinfo` or hand-edited generated PWA files (`sw.js`, `workbox-*.js`) — see `frontend.mdc` PWA section.

## Checklist before merging

- [ ] Seed outlet name changes update both `backend/app/data/bd_sources_seed.py` and `frontend/src/lib/seed-source-names.ts`
- [ ] Outlet ownership changes update seed **`owner_name`** / **`owner_url`** (and parent when set) and stay consistent with the **`source-media-ownership.ts`** fallback
- [ ] Coverage spectrum changes stay aligned in `perspectives.ts`, `reporting-spectrum.ts`, `story-topics.ts`, and the vocabulary in `khatinews.mdc` / `.cursorrules`
- [ ] Story language stays one combined feed: Bangla story title, original article headlines, English title only when the cluster has no Bangla headline — no language switch and no translation of every title (`khatinews.mdc`, `.cursorrules`, `frontend.mdc`)
- [ ] Cross-language clustering stays in `story_match.py` and `backend/tests/test_story_match.py`, and the RSS bullets in `khatinews.mdc` / `backend.mdc`
- [ ] Story-page reveals stay one-at-a-time via `pickSharpestRevealKind` (ownership wins a tie) in `StoryDetailPanel` and `story-share-card.ts`
- [ ] New routes or proxies appear in `backend.mdc` and/or `frontend.mdc` API lists (incl. **`app/api/me/*`**, admin **`sources/[id]/import`**)
- [ ] New top-level packages get a scoped `.mdc` (e.g. **`chrome-extension.mdc`**) and a row in the **File map** above
- [ ] New **`frontend/src/lib/*`** helpers referenced in `frontend.mdc` domain list when agents should reuse them
- [ ] Supabase schema changes update `supabase/migrations/`, regenerate **`database.types.ts`**, and extend **`supabase.mdc`** + this doc’s activity row when tables touch follows/reads/clicks
- [ ] Backend **`009+`** or pooler env changes reflected in **`backend.mdc`**, **`khatinews.mdc`**, and the hosted-Supabase row here; run **`npm run setup:supabase`** only documents templates — never commit real passwords
- [ ] Home or nav UX changes reflected in `frontend.mdc` and this doc’s product-area table when behavior moves between routes
- [ ] Story share/OG or detail chrome changes reflected in `frontend.mdc`, `story-share.ts` row here, this doc’s **Story detail** convention bullet, and `.env.example` when new public env vars are added
- [ ] Production-impacting changes update **`docs/DEPLOYMENT.md`** (order, migrations, PWA notes) and the **Production release & PWA chunks** row here when behavior moves
- [ ] Product terms (blindspot, Pro gates, verification) match `khatinews.mdc` vocabulary
- [ ] Root `.cursorrules` still points at `.cursor/rules/` and does not contradict the `.mdc` files
- [ ] **Out of scope** blocks in `.cursorrules` and `khatinews.mdc` stay aligned (RedirHub; free AI video / voice-chat tangents)
- [ ] No secrets, DSNs, or production keys in any rule file
