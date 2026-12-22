# Phase 0 — Baseline & Preflight Record

**Date:** 2026-12-16
**Baseline Commit:** `2795548` (`feat(billing,ui): add full editable invoices with updatedAt sync and responsive mobile UI overhaul`)
**Baseline Tag:** `audit-baseline`
**Audit Branch:** `audit/full-remediation`

---

## 1. Detected Stack & Environment Versions

| Component | Detected Version / Value | Source |
|---|---|---|
| Package Manager | `npm 11.21.3` (`package-lock.json` lockfileVersion 3) | `npm -v`, `package-lock.json` |
| Node.js | `v26.15.0` (Windows x64) | `node -v` |
| Git | `2.56.1.windows.2` | `git --version` |
| Python | `C:\Python315\python.exe` | `Get-Command python` |
| Framework | React `18.3.1`, Vite `6.4.5`, TypeScript `5.9.3`, Tailwind CSS `3.4.19` | `npm ls --depth=0` |
| Data / Backend Client | `@supabase/supabase-js@2.118.0` | `npm ls --depth=0` |
| Charts / Utils | `recharts@2.15.4`, `date-fns@4.4.0`, `lucide-react@0.468.0`, `clsx@2.1.1`, `tailwind-merge@2.6.1` | `npm ls --depth=0` |
| Installed Browser | Microsoft Edge (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`) | `Test-Path` |
| Missing Local Runtimes | `eslint`, `vitest`, `playwright`, `docker`, `supabase`, `psql`, `deno`, `gh`, `rg` | `Get-Command` / `npx --no-install` |

---

## 2. Baseline Verification Commands (Exact Results)

| Check | Command | Exit Code | Result & Exact Output Summary | Artifact |
|---|---|---|---|---|
| Dependency tree | `npm ls --depth=0` | `0` | All 16 direct/dev dependencies resolved in `node_modules/` | — |
| Type-check | `npx --no-install tsc --noEmit` | `0` | 0 TypeScript errors. **Caveat:** `tsconfig.json` has `"include": ["src"]`; `supabase/functions/*` and `scripts/*` are not type-checked. | [baseline-tsc.txt](tool-output/baseline-tsc.txt) |
| Production build | `npm run build` (`tsc --noEmit && vite build`) | `0` | Built in `32.39s` (`2099 modules transformed`). Largest chunks: `dist/assets/index-CfY_s_LW.js` (`611.65 kB` / `158.94 kB` gzip), `dist/assets/DashboardOverview-B3yLLzz1.js` (`454.52 kB` / `121.65 kB` gzip), `dist/assets/index-D0ZijHFy.css` (`56.98 kB` / `9.99 kB` gzip). `vite.config.ts` sets `chunkSizeWarningLimit: 1000`. | [baseline-build.txt](tool-output/baseline-build.txt) |
| Linter | `npx --no-install eslint --version` | `1` (canceled) | **NOT RUN / NOT INSTALLED.** `package.json` has no `lint` script; `eslint` is not in `package.json` or `node_modules/`. Note: `.eslintrc.cjs` exists in repo root and references paths (`src/lib/supabase.ts`, `src/pages/**`, `src/stores/**`) that do not exist in `src/`. | — |
| Automated tests | N/A | N/A | **NOT CONFIGURED / NOT RUN.** `package.json` has no `test` script and no JS/TS test runner (`vitest`/`jest`). `supabase/tests/rls_and_billing.sql` (242 lines, pgTAP) exists on disk, but `supabase`, `docker`, `psql`, and `pg_prove` are not installed on host. | — |
| Dependency audit | `npm audit --json` | `1` | 1 moderate vulnerability: `semver` `6.0.0 - 6.3.1` ReDoS (`GHSA-rfgr-cjwv-66j6`) inside dev-only `@babel/core` and `@babel/helper-compilation-targets`. | [npm-audit.txt](tool-output/npm-audit.txt) |

---

## 3. Safe Local Environment & Production Boundary

- **Active `.env.local` inspection (masked):**
  - `VITE_SUPABASE_URL=https://ruzdhrnltaftxtkgymtk.supabase.co/<MASKED>` (REMOTE LIVE PROJECT)
  - `VITE_SUPABASE_ANON_KEY=<MASKED len=46>`
  - `SUPABASE_SERVICE_ROLE_KEY=<MASKED len=41>`
  - `VITE_PUBLIC_UPI_ID=<MASKED len=19>`
  - `VITE_PUBLIC_PAYEE_NAME=<MASKED len=14>`
- **Hardcoded fallback in source (`src/services/supabaseClient.ts:6-8,32-33`):** Even without `.env.local`, `getSupabaseConfig()` defaults to `DEFAULT_SUPABASE_URL = 'https://ruzdhrnltaftxtkgymtk.supabase.co'` and `DEFAULT_SUPABASE_ANON_KEY` unless overridden by both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (and not overridden by `localStorage` `tcn_live_db_url`).
- **Local DB/Emulator status:** Neither Docker, Supabase CLI, PostgreSQL, nor Deno is available locally. Therefore:
  - **Zero** live DB queries, migrations, seeds, Edge Function invocations, or live browser requests will be run against `ruzdhrnltaftxtkgymtk.supabase.co`.
  - Phase 3 dynamic testing will run solely against an isolated in-memory/local mock transport (`VITE_SUPABASE_URL=http://127.0.0.1:54321`, stubbed `fetch`/Supabase client, isolated `localStorage`) so no network traffic touches production.
  - Real PostgreSQL RLS/RPC/constraint execution and Deno Edge Function runtime execution will be marked **NOT VERIFIED** dynamically unless local Docker/Supabase/psql/Deno is supplied.

---

## 4. Available Runtime Evidence & INPUTS NEEDED

### Available in Repository
- Git commit history (`git log --oneline --all`, 30 commits recorded in [git-log-oneline.txt](tool-output/git-log-oneline.txt)) reveals prior incidents and hotfixes:
  - `cb9cf8b`: "restore previous reservation records, fix cloud wipe bug and guarantee bulletproof persistence"
  - `ba5cba7`: "eliminate bill resurrection loop on cloud sync so deleted invoices stay deleted"
  - `7359d2a`: "guarantee live Supabase session and bill persistence across devices and prevent Start Game showing on booked tables"
  - `6cbd47f`: "resolve React null hook dispatcher error across panels..."
  - `576b9a8`: "prevent old unbilled beverages from automatically attaching to new table bookings and sessions"
- No CI/CD workflow directory (`.github/`), Vercel/Netlify config, or local application log files exist in the repository.

### INPUTS NEEDED (from Owner, non-blocking)
1. **Production logs for failure windows:** Supabase API / PostgREST logs, Postgres logs, and Edge Function logs (`ruzdhrnltaftxtkgymtk`) during intermittent errors.
2. **Hosting / deploy configuration & errors:** Hosting provider (e.g., Vercel/Netlify/Cloudflare Pages) build/deploy logs, configured runtime env vars, and custom HTTP headers.
3. **Browser console errors & reproduction notes:** Exact console errors, network failures (4xx/5xx/WebSocket disconnects), screenshots, and device/browser types (iPad Safari PWA vs Desktop Chrome) when intermittent glitches occur.
4. **Live Supabase database schema & RLS state:** Confirmation of which SQL files (`supabase/full_schema_setup.sql` vs `supabase/migrations/0001..0018`) were actually applied in production, plus `pg_stat_statements` / slow-query logs if any.
5. **Auth / Edge Function deployment status:** Whether any Edge Functions (`supabase/functions/*`) are currently deployed in prod and what Supabase Auth providers / secrets are configured.
