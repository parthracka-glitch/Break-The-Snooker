# Phased Remediation & Execution Plan — The Q Nation Operations Suite

**Baseline Tag:** `audit-baseline` (`2795548`) | **Working Branch:** `audit/full-remediation`  
**Gate Rule:** No application code (`src/`, `public/`, `supabase/`, `package.json`, `.agents/`, `scripts/`) has been altered prior to explicit owner **`"APPROVED"`**.

---

## Mandatory Sequencing Overview

1. **Batch 0 — Owner Pre-Flight (Manual, Mandatory Before Any Code/DB Change):** Database backup/export, secret rotation + git history purge, and resolution of 5 Owner Decisions.
2. **Batch 1 — Safety Nets (`NO-DATA-IMPACT`):** Structured client logger/error hook, safe production `ErrorBoundary`, DB connectivity/health check helper.
3. **Batch 2A — Security, Secrets & Access-Control Client Containment (`NO-DATA-IMPACT`):** Scrub leaked API keys & hardcoded prod fallback, remove auth bypass backdoors & `8888` hints, lock Floor Staff out of `Clear All` & unauthenticated `EditBill`, fix CSV injection, add CSP/security headers, halt pre-auth auto-seeding of PII *(after confirming DB backup in Batch 0)*.
4. **Batch 2B — Server Auth, RLS & Edge Function Hardening (`DATA-AFFECTING` — Explicit Approval + Backup Required):** Replace open `public` RLS with Supabase Auth + role-scoped policies, fix/harden Edge Functions (`F-06`) & latent v2 SQL bugs (`F-23`).
5. **Batch 3A — Intermittent Sync Glitches & Functional Bugs (`NO-DATA-IMPACT`):** Fix Realtime `DELETE` `payload.old`, `pauseSession`/`resumeSession` `syncTable`, PostgREST `{ error }` retry queueing, `/rest/v1/menu_items` 404 storm, `BillingContext [bookings]` churn & local bill drop, `clearBookingsStorage` backup purge, offline queue replay metadata, `sw.js` offline fallback, `RevenueReports` split totals, `settleTableBill` wallet/override order + double-click lock, 16 IST date drift sites, empty-phone collision, and cancel-preview auto-resume.
6. **Batch 3B — Additive DB Constraints & Server Counters (`ADDITIVE-MIGRATION` — Explicit Approval + Backup Required):** Add missing columns on `game_tables`, unique `invoice_number` sequence/index, and atomic wallet debit RPC.
7. **Batch 4 — Performance & Asset Optimization (`NO-DATA-IMPACT`):** Prune `82 MB` unused videos/PNGs, convert table cards to `<150 KB` WebP, replace 4s polling with Realtime + visibility sync, split Recharts chunks, close `BroadcastChannel`.
8. **Batch 5 — Code Quality, A11y, SEO & CI (`NO-DATA-IMPACT`):** Install `eslint` + `vitest` + CI workflow, remove `user-scalable=no`, expand `<44px` PWA buttons, add Modal focus trap/`aria-modal` & input labels, consolidate `manifest.webmanifest`/`robots.txt`/docs, delete dead `user.types.ts`.

---

## Batch 0: Owner Pre-Flight (Manual Actions — Blocking)

> [!CAUTION]
> **DO NOT SKIP BATCH 0.** Running `Batch 2A` (`initialBookings` cleanup) or any `Batch 2B`/`Batch 3B` migration without a verified backup risks permanent data loss or locking out active floor terminals.

### Step 0.1 — Production Database Snapshot & Live Schema Verification
- **Finding IDs:** `F-01`, `F-03`, `F-23`
- **Owner Action:** In Supabase Dashboard (`ruzdhrnltaftxtkgymtk`) or `pg_dump`, export a full compressed database backup **and** export `pg_dump --schema-only` + row counts for `game_tables`, `game_sessions`, `bookings`, `customers`, `bills`, `orders` (plus verify whether any tables/functions from `0001..0018` exist). Confirm all `262` historical bookings already exist in `bookings`.
- **Data Class:** `NO-DATA-IMPACT` (Read-only export)

### Step 0.2 — Secret Rotation & Git History Purge
- **Finding IDs:** `F-04`, `F-01`
- **Owner Action:**
  1. Immediately revoke and rotate the exposed `21st.dev` API key (`21st_sk_c360...[MASKED]...01ef`) committed in `939075b`.
  2. Plan Supabase `anon`/`service_role` key review/rotation once `Batch 2B` RLS policies close public anonymous access (rotating `anon` key early before removing open RLS only buys partial mitigation; keeping open RLS is still unsafe).
  3. After `Batch 2A` removes the literal key from tracked files, scrub git commit history using `git filter-repo` or BFG before making the repo public or sharing clones.
- **Data Class:** `NO-DATA-IMPACT`

### Step 0.3 — Resolve 5 Owner Decisions
- Confirm Decisions 1–5 from [`AUDIT_REPORT.md`](file:///e:/The-Q-Nation/docs/audit/AUDIT_REPORT.md#L139-L144) (Schema strategy, billing rounding vs exact minute, Supabase Auth vs kiosk PIN workflow, `initialBookings.ts` & `82 MB` media removal, Staff dashboard KPI visibility).

---

## Batch 1: Safety Nets & Production Observability (`NO-DATA-IMPACT`)

### Step 1.1 — Structured Client Logger & Error Capture Hook
- **Finding IDs:** `F-25`, `F-07`
- **Change:** Add `src/utils/logger.ts` providing structured `warn`/`error` logging with sensitive-field redaction (mask phones/PINs/tokens) and ring-buffered last-50 client events exportable for diagnostics + global `window` `error` and `unhandledrejection` handlers in `src/main.tsx`.
- **Files touched:** `src/utils/logger.ts` (new), `src/main.tsx`
- **Risk:** Very low (additive telemetry wrapper only; never blocks UI).
- **Dependencies:** None.
- **Test proving the bug:** Unit check asserting `window.unhandledrejection` / structured sync failure produces zero tracked diagnostic events at baseline.
- **Test proving no regression:** `npx --no-install tsc --noEmit`, `npm run build`, `tests/01`, `tests/03` `E2E-01` & `E2E-02`.
- **Rollback method:** `git revert <commit>` restores direct console logging cleanly.
- **Data class:** `NO-DATA-IMPACT`

### Step 1.2 — Production-Safe `ErrorBoundary` (Stop Stack Leakage)
- **Finding IDs:** `F-07`, `F-25`
- **Change:** Gate `{this.state.errorInfo.componentStack}` rendering in `src/components/ui/ErrorBoundary.tsx:106-109` behind `import.meta.env.DEV`, log sanitized error context via `logger.ts`, and preserve reload/recovery button in production.
- **Files touched:** `src/components/ui/ErrorBoundary.tsx`
- **Risk:** Minimal.
- **Dependencies:** Step 1.1.
- **Test proving the bug:** Phase 7 unit/render test confirming thrown child component renders `componentStack` in prod bundle at baseline.
- **Test proving no regression:** Render test verifying fallback UI renders clean user message without internal component paths in production mode; `tests/03` `E2E-04`.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Step 1.3 — Lightweight Health Check & Sync Diagnostic Indicator
- **Finding IDs:** `F-25`, `F-12`
- **Change:** Add `dbService.checkHealth()` in `src/services/db.ts` performing a single lightweight `HEAD`/limit-1 check (only when invoked manually or on Settings tab, never adding 4s load) returning `{ configured, reachable, offlineQueueDepth, lastError }`, surfaced in `DatabaseSettings.tsx`.
- **Files touched:** `src/services/db.ts`, `src/features/admin/DatabaseSettings.tsx`
- **Risk:** Low.
- **Dependencies:** Step 1.1.
- **Test proving the bug:** Assert no health telemetry or queue-depth check exists on `dbService` at baseline.
- **Test proving no regression:** `tests/02` `CHAR-07`, `CHAR-08`.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Batch 1 Checklists
- **Pre-deploy:** Verify `Batch 0` complete; run `tsc --noEmit`, `npm run build`, and `tests/01`–`03`.
- **Post-deploy:** Load app in incognito, open Diagnostics / Database panel, verify zero uncaught console errors and simulated offline queue depth indicator works cleanly.

---

## Batch 2A: Security, Secrets & Access-Control Client Containment (`NO-DATA-IMPACT`)

> [!IMPORTANT]
> **Notice:** Step 2A.6 (removing `initialBookings.ts` PII auto-seed) requires owner confirmation from **Batch 0 Step 0.1** that all 262 historical bookings exist safely in remote DB `bookings`.

### Step 2A.1 — Scrub Hardcoded `21st_sk_*` API Secret from Repo Files
- **Finding IDs:** `F-04`
- **Change:** Replace literal `"x-api-key": "21st_sk_..."` in `.agents/mcp_config.json:7` and `scripts/mcp-21st.cjs:7` with env var resolution (`process.env.TWENTYFIRST_API_KEY`, throwing explicit config error if missing).
- **Files touched:** `.agents/mcp_config.json`, `scripts/mcp-21st.cjs`
- **Risk:** Minimal (local dev tooling only; production frontend unaffected).
- **Dependencies:** Batch 0 Step 0.2 (rotate key & scrub git history separately).
- **Test proving the bug:** `tests/01` `EXPECTED-FAIL [F-04]`.
- **Test proving no regression:** Remove `expectBugFailure` on `[F-04]` in `tests/01` and confirm PASS + `npm run build`.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Step 2A.2 — Remove Hardcoded Production Supabase Credentials Fallback
- **Finding IDs:** `F-01`
- **Change:** Remove `DEFAULT_SUPABASE_PROJECT_ID`, `DEFAULT_SUPABASE_URL`, and `DEFAULT_SUPABASE_ANON_KEY` fallback constants from `src/services/supabaseClient.ts:6-33`; read exclusively from `import.meta.env.VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (with explicit offline/unconfigured banner instead of dialing prod when env vars absent). Check `.env.example` / build pipeline env injection before deploying so production Vite build has env vars configured!
- **Files touched:** `src/services/supabaseClient.ts`, `src/features/admin/DatabaseSettings.tsx` (status UI if unconfigured)
- **Risk:** Medium — **build host (Vercel/Netlify) MUST have `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` set in deploy environment**, otherwise deployed bundle enters local-only mode.
- **Dependencies:** Verify hosting env vars in Batch 0 Step 0.1 / Inputs Needed.
- **Test proving the bug:** `tests/01` `EXPECTED-FAIL [F-01]`.
- **Test proving no regression:** Unwrap `expectBugFailure` `[F-01]` -> PASS; verify local Vite dev/build reads `.env.local` & `tests/02` `CHAR-07` still passes with local test config.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Step 2A.3 — Eliminate Auth Backdoors (`'admin'`, `'admin123'`, `'staff'`) & `'Default: 8888'` UI Hints
- **Finding IDs:** `F-02`
- **Change:** Delete `trimmed.toLowerCase() === 'admin' || trimmed === 'admin123'` and `trimmed.toLowerCase() === 'staff'` from `src/context/AuthContext.tsx:116-123`; remove `Default: 8888` labels from `AdminDeleteConfirmModal.tsx:139`, `EditBillAmountModal.tsx:179`, `SettleBillModal.tsx:847`, and explicit `'8888'`/`'1234'` literals from `SecuritySettings.tsx:171,451-452`; verify actual stored Admin PIN before destructive/edit operations.
- **Files touched:** `src/context/AuthContext.tsx`, `src/components/ui/AdminDeleteConfirmModal.tsx`, `src/features/billing/EditBillAmountModal.tsx`, `src/features/billing/SettleBillModal.tsx`, `src/features/admin/SecuritySettings.tsx`
- **Risk:** Low — check whether any active floor staff still type `'admin123'` instead of actual PIN before deploying.
- **Dependencies:** Communicate active terminal PINs cleanly to staff; full cryptographic auth happens in Batch 2B.
- **Test proving the bug:** `tests/03` `EXPECTED-FAIL [F-02]`.
- **Test proving no regression:** Unwrap `[F-02]` -> PASS; run `tests/03` `E2E-01` (valid Staff PIN login still succeeds) & `E2E-02`.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Step 2A.4 — Enforce Admin Authorization on `Clear All`, `EditBillModal`, `editBillAmount`, `softDeleteBill`
- **Finding IDs:** `F-05`
- **Change:** Hide and block `Clear All` inside `src/features/billing/TransactionHistory.tsx:156-169` unless `currentUser?.role === 'admin'` **and** Admin PIN re-verification passes; guard `EditBillModal` opening (`TransactionHistory.tsx:354` & `InvoiceReceipt.tsx:321`) per Owner Decision 3; verify `_adminPin` inside `BillingContext.tsx:878-945` (`editBillAmount`, `softDeleteBill`) instead of ignoring it.
- **Files touched:** `src/features/billing/TransactionHistory.tsx`, `src/features/billing/EditBillModal.tsx`, `src/features/billing/InvoiceReceipt.tsx`, `src/context/BillingContext.tsx`
- **Risk:** Low (confirm with owner Decision 3 whether Staff may edit bills if entering live Admin PIN or Admin-only).
- **Dependencies:** Step 2A.3 & Owner Decision 3.
- **Test proving the bug:** `tests/03` `EXPECTED-FAIL [F-05]`.
- **Test proving no regression:** Unwrap `[F-05]` -> PASS; verify Admin can still edit/soft-delete bills with valid PIN while Staff cannot trigger `Clear All`.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Step 2A.5 — Neutralize CSV Formula Injection + Add CSP/Security Headers (`vercel.json`) + `noopener`
- **Finding IDs:** `F-07`, `F-08`
- **Change:** Prefix cell strings starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` in `src/utils/exportBookings.ts:9-13`; add `'noopener,noreferrer'` on `window.open` fallback at `exportBookings.ts:475`; add `vercel.json` setting `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict CSP permitting Supabase HTTPS/WSS & Google Fonts.
- **Files touched:** `src/utils/exportBookings.ts`, `vercel.json` (new)
- **Risk:** Low-Medium (verify CSP does not block live Supabase URL or font stylesheets in isolated Edge preview).
- **Dependencies:** None.
- **Test proving the bug:** `tests/01` `EXPECTED-FAIL [F-07]`.
- **Test proving no regression:** Unwrap `[F-07]` -> PASS + `tests/01` `CHAR-06` CSV quoting PASS + CSP smoke load in Edge `tests/03`.
- **Rollback method:** `git revert <commit>` (delete `vercel.json` if host uses non-Vercel custom headers).
- **Data class:** `NO-DATA-IMPACT`

### Step 2A.6 — Halt Unauthenticated PII Seed Upload & Strip `157` Phone Numbers from Client Bundle
- **Finding IDs:** `F-03`
- **Change:** Stop `TableContext.tsx:134-144` from uploading local/initial `bookings` when `remoteBookings.length === 0` (especially unauthenticated!), replace `src/data/initialBookings.ts` 262 historical records with empty default array `[]`, and move any sanitized dev seed helper strictly to local test fixtures (`tests/`).
- **Files touched:** `src/data/initialBookings.ts`, `src/context/TableContext.tsx`
- **Risk:** High if run without checking remote DB first (`F-03`: if remote DB were empty, new devices wouldn't auto-upload).
- **Dependencies:** **Batch 0 Step 0.1** (Owner verifies historical bookings already exist safely in Supabase!).
- **Test proving the bug:** `tests/01` `EXPECTED-FAIL [F-03]` & `tests/03` `EXPECTED-FAIL [F-03/F-09]`.
- **Test proving no regression:** Unwrap `[F-03]` & `[F-03/F-09]` -> PASS; verify `tests/03` booking creation (`E2E-03`) persists new bookings cleanly.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT` once DB verified populated (depends on Batch 0 verification!).

### Batch 2A Checklists
- **Pre-deploy:** Confirm host build env has `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`; confirm Batch 0 snapshot exists and bookings exist in DB; run `tests/01`–`03`.
- **Post-deploy:** Verify LoginScreen fires zero booking POSTs, verify `'admin123'` rejected, inspect HTTP response headers (`X-Frame-Options`, `Content-Security-Policy`, `Referrer-Policy`), verify Admin PIN modal does not say `Default: 8888`.

---

## Batch 2B: Server Auth, Role-Scoped RLS & Edge Function Hardening (`DATA-AFFECTING`)

> [!CAUTION]
> **GATED ON EXPLICIT APPROVAL + OWNER DECISIONS 1 & 3 + BATCH 0 DB BACKUP.** Never apply SQL/RLS directly without backing up production DB first and testing on disposable Postgres!

### Step 2B.1 — Implement Real Operator Authentication (Supabase Auth) & Server RLS
- **Finding IDs:** `F-01`, `F-02`, `F-05`
- **Change:** Replace `FOR ALL TO public USING (true) WITH CHECK (true)` on all 6 tables (`full_schema_setup.sql:210-229`) with additive Auth-backed RLS (`TO authenticated` using role claims / `staff_profiles` lookup, blocking anonymous `anon` access to PII/bills/customers/tables) paired with frontend Supabase Auth session in `AuthContext.tsx` + optional fast local PIN unlock *after* session authentication.
- **Files touched:** New additive migration `supabase/migrations/2026xxxx_auth_rls_hardening.sql`, `src/context/AuthContext.tsx`, `src/features/auth/LoginScreen.tsx`, `src/services/db.ts`
- **Risk:** **HIGH** — deploying RLS without rolling out authenticated client simultaneously causes immediate HTTP 401/403 outage for terminals! Deploy additive Auth support + user accounts first, verify login in staging, then enable restrictive RLS.
- **Dependencies:** Batch 0 + Owner Decisions 1 & 3 + Batch 2A.
- **Test proving the bug:** PostgREST `anon` request without JWT currently returns 200 on `/rest/v1/customers` & `/rest/v1/bills`.
- **Test proving no regression:** Permission matrix tests (`anonymous` 401/403, `staff` can read/update sessions/orders but cannot delete `bills`, `admin` full access) + `E2E-01`, `E2E-02`.
- **Rollback method:** Additive SQL rollback script restores previous policies temporarily while investigating any client auth failure; `git revert` client commit.
- **Data class:** `DATA-AFFECTING` (requires operator accounts provisioning + backup + owner approval).

### Step 2B.2 — Harden / Repair Unused Edge Functions & Latent v2 SQL Bugs
- **Finding IDs:** `F-06`, `F-23`
- **Change:**
  - Fix Edge functions: require verified Supabase JWT + admin/staff role check in `payments-create-order`, `payments-refund`, `payments-verify`, `admin-create-staff`; reject unsigned webhooks in `payments-webhook` (`isValid = false` when no valid HMAC signature header); require Turnstile token when secret set in `public-booking-create`; restrict CORS origin via `ALLOWED_ORIGIN` env var.
  - Fix latent v2 migration bugs (`0006` `op_log.result` column name, `0009` `settled_at`/`start_at`, `0016:230` `(v_payment.amount_paise::numeric / 100.0)`, `0017:209` restrict `customers_own_update` from modifying `wallet_balance`/`tier`) OR clearly mark/archive unused v2 artifacts per **Owner Decision 1**.
- **Files touched:** `supabase/functions/*/index.ts`, `supabase/migrations/*` (or new corrective migration per Decision 1).
- **Risk:** Medium (check live deployed Edge functions list from Batch 0 Inputs Needed first).
- **Dependencies:** Batch 0 + Owner Decision 1.
- **Test proving the bug:** Edge function test rejecting missing JWT & unsigned webhook; SQL unit check on `0016:230` non-integer paise (`15050` -> `150.50`, not `150.00`).
- **Test proving no regression:** Full payment mock + `supabase/tests/rls_and_billing.sql` against local disposable Postgres once provisioned.
- **Rollback method:** Redeploy previous function bundle / revert SQL migration.
- **Data class:** `DATA-AFFECTING` (security policy / Edge server behavior).

---

## Batch 3A: Intermittent Sync Glitches & Functional Bugs (`NO-DATA-IMPACT`)

### Step 3A.1 — Fix Realtime `DELETE` `{}` Bug + Stop `/rest/v1/menu_items` 404 + Gate Polling on Auth
- **Finding IDs:** `F-10`, `F-14`
- **Change:**
  - In `src/services/db.ts:1018-1062` (all 6 Realtime handlers), select `payload.eventType === 'DELETE' ? payload.old : payload.new`.
  - In `src/services/db.ts:570-605` (`fetchMenu`), read menu config row from `orders` directly without probing nonexistent `/rest/v1/menu_items` on every 4s poll (unless Owner Decision 1 enables v2 `menu_items`).
  - Gate polling & Realtime subscriptions in `App.tsx` (or inside contexts via `useAuth().isAuthenticated`) so unauthenticated `LoginScreen` makes **zero** background data polls (`F-14`).
- **Files touched:** `src/services/db.ts`, `src/context/TableContext.tsx`, `src/context/BillingContext.tsx`, `src/context/CafeContext.tsx`, `src/context/CustomerContext.tsx`, `src/App.tsx`
- **Risk:** Low.
- **Dependencies:** None (safe independent deploy after Batch 1).
- **Test proving the bug:** `tests/02` `EXPECTED-FAIL [F-10]` & `EXPECTED-FAIL [F-14]`.
- **Test proving no regression:** Unwrap `[F-10]` & `[F-14]` -> PASS; run `edge-dynamic-audit` confirming 0 `/rest/v1/menu_items` 404s and 0 pre-login data requests.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Step 3A.2 — Fix Pause/Resume Table Sync, `syncTable` Field Drops & Poll Overwrite Storms
- **Finding IDs:** `F-09`, `F-11`, `F-12`, `F-13`
- **Change:**
  - Call `dbService.syncTable(updatedTable)` inside `pauseSession` & `resumeSession` (`TableContext.tsx:312-349`); include `shortCode`, `ratePerMinute`, `minMinutes`, `currentSessionId`, `locationZone` in `dbService.syncTable` (`db.ts:660-668`, gracefully skipping missing columns on `PGRST204` until Step 3B.1 runs!).
  - Remove `[bookings]` from `BillingContext.tsx:230` `useEffect` dependency array; non-destructively merge local unsynced/pending-queue records with `remoteBills` (`BillingContext.tsx:167-180`) instead of dropping unsynced bills; purge `tcn_bookings_backup` inside `clearBookingsStorage()` (`storage.ts:51-59`).
  - Check `{ error }` across all 10 `db.ts` write/delete methods (`618..989`) and enqueue failed ops into offline queue with structured toast/indicator warning.
  - Fix `flushOfflineQueue` (`db.ts:147-160, 1162-1226`) to preserve session `isDeleted`/`deletedAt`/`deletedBy`/`deleteReason`, order metadata wrapper, menu config syncs, and reset `billsTableSupportsUpdatedAt` probe flag on retry/backoff (`db.ts:29`).
- **Files touched:** `src/services/db.ts`, `src/context/TableContext.tsx`, `src/context/BillingContext.tsx`, `src/context/CustomerContext.tsx`, `src/context/CafeContext.tsx`, `src/utils/storage.ts`
- **Risk:** Medium — merge logic must respect `updatedAt` timestamps and delete tombstones so deleted items don't resurrect across devices.
- **Dependencies:** Step 1.1 (`logger.ts`), Step 3A.1.
- **Test proving the bug:** `tests/02` `EXPECTED-FAIL [F-11]`, `[F-12]`, `[F-13]` & `tests/03` `EXPECTED-FAIL [F-11]`.
- **Test proving no regression:** Unwrap `[F-11]`, `[F-12]`, `[F-13]` -> PASS; verify `CHAR-07`, `CHAR-08`, `E2E-02`, plus new Phase 7 test confirming offline settled bill is preserved after poll + syncs on reconnect.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Step 3A.3 — Fix Functional & Accounting Bugs (Split Revenue, Wallet/Override, IST Dates, Empty Phone, Modal Cancel, SW Offline)
- **Finding IDs:** `F-16`, `F-17`, `F-18`, `F-19`, `F-20`, `F-21`
- **Change:**
  - `RevenueReports.tsx:82-97`: extract shared channel aggregation helper supporting `'split'` (`splitDetails`) for both All-Time and Daily cards (`F-18`).
  - `BillingContext.tsx:359-415` & `SettleBillModal.tsx`: compute `effectiveFinalTotal` *before* calling `deductWallet` and updating `cust.totalSpent`; add `isSettling` guard lock on `Final Done` button (`F-17`).
  - Replace all 16 `toISOString().split('T')[0]` UTC calls with `getLocalDateString()` (`src/utils/formatters.ts`) (`F-19`).
  - `StartSessionDialog.tsx:50-54`: require `cleanDigits.length >= 6` before auto-matching customer by phone (`F-20`).
  - `TableCard.tsx:369-374`: track whether table was active prior to `Stop Timer & Preview Bill` and resume automatically if `SettleBillModal` is cancelled (`F-21`).
  - `public/sw.js:105-109`: return cached fallback / `Response.error()` in `.catch()`, bump `CACHE_NAME` (`F-16`).
- **Files touched:** `src/features/reports/RevenueReports.tsx`, `src/context/BillingContext.tsx`, `src/features/billing/SettleBillModal.tsx`, `src/features/tables/StartSessionDialog.tsx`, `src/features/tables/TableCard.tsx`, `public/sw.js`, plus 16 IST date files (`DashboardAnalyticsCharts.tsx`, `BookingManager.tsx`, `ManualNotebookEntryModal.tsx`, `CustomerContext.tsx`, `exportBookings.ts`, `db.ts`, etc.).
- **Risk:** Low.
- **Dependencies:** Owner Decision 2 only if pricing formula itself changes (preview cancel resume stays safe under both formulas).
- **Test proving the bug:** `tests/03` `EXPECTED-FAIL [F-18]`; add Phase 7 unit/E2E tests for `F-17` (override wallet amount), `F-19` (00:30 IST date), `F-20` (`"—"` phone lookup), `F-21` (cancel preview resumes clock), `F-16` (SW `.catch()` returns Response/Error, never `undefined`).
- **Test proving no regression:** `CHAR-01..06`, `E2E-02`.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Batch 3A Checklists
- **Pre-deploy:** Verify Batch 1 & 2A healthy in prod; verify all `tests/01..03` expected-fails converted to passing tests pass (`0` skipped).
- **Post-deploy:** Test Pause -> wait 10s across 2 open browser tabs (remains Paused); verify RevenueReports split bill totals match Cash/UPI cards; verify midnight IST `00:30` creates today's booking date; verify SW cache version upgraded.

---

## Batch 3B: Additive Schema Extensions, Unique Invoice Sequence & Atomic Wallet (`ADDITIVE-MIGRATION`)

> [!CAUTION]
> **REQUIRES OWNER APPROVAL + VERIFIED BATCH 0 BACKUP + OWNER DECISION 1.** Zero `DROP`, `TRUNCATE`, `ALTER COLUMN TYPE`, or destructive `UPDATE`/`DELETE`.

### Step 3B.1 — Additive Columns, Performance Indexes, Invoice Sequence/Uniqueness & Atomic Wallet RPC
- **Finding IDs:** `F-11`, `F-15`, `F-17`, `F-23`
- **Change:**
  - Additively extend live `game_tables` with missing columns (`ADD COLUMN IF NOT EXISTS short_code TEXT`, `rate_per_minute NUMERIC`, `min_minutes INTEGER`, `current_session_id TEXT`, `location_zone TEXT`) (`F-11`).
  - Add b-tree indexes on high-traffic filter/sort columns (`bills(settled_at DESC)`, `bills(invoice_number)`, `game_sessions(status)`, `bookings(booking_date)`).
  - Add Postgres `SEQUENCE` + `DEFAULT` / RPC `next_invoice_number()` + client `crypto.randomUUID()` entity IDs (`F-15`) and additive `UNIQUE` index on `bills(invoice_number)` *only after* verifying existing prod rows contain zero historical duplicates (if duplicates exist, apply partial unique index starting at transition date or deduplicate non-destructively per Owner input).
  - Add additive atomic PL/pgSQL RPC `rpc_deduct_wallet_safe(customer_id, amount, bill_id)` checking `wallet_balance >= amount` atomically in DB (`F-17`).
- **Files touched:** New additive migration `supabase/migrations/2026xxxx_additive_integrity.sql`, `src/services/db.ts`, `src/context/BillingContext.tsx`, `src/context/CustomerContext.tsx`, 73 `Date.now()` ID call sites.
- **Risk:** Medium — duplicate pre-existing `invoice_number` rows in prod would cause plain `CREATE UNIQUE INDEX` to fail; check pre-flight read-only query `SELECT invoice_number, count(*) FROM bills GROUP BY 1 HAVING count(*) > 1` before applying index!
- **Dependencies:** Batch 0 backup + Owner Decision 1 + Batch 3A.
- **Test proving the bug:** `tests/03` `EXPECTED-FAIL [F-15]` (concurrent duplicate invoice numbers).
- **Test proving no regression:** Unwrap `[F-15]` -> PASS across concurrent browser terminals; `tests/02` `CHAR-07`, `CHAR-08`.
- **Rollback method:** Client reverts to fallback UUIDs cleanly; DB columns & sequence remain additive/harmless (`DROP FUNCTION IF EXISTS rpc_deduct_wallet_safe`, etc. if needed).
- **Data class:** `ADDITIVE-MIGRATION`

### Batch 3B Checklists
- **Pre-deploy:** Verify Batch 0 backup fresh; run read-only duplicate check on `invoice_number`; dry-run migration against local disposable Postgres snapshot cloned from live schema.
- **Post-deploy:** Settle two simultaneous test sessions on two devices; confirm distinct sequential invoice numbers and matching `wallet_balance` / `rate_per_minute` persistence after reload.

---

## Batch 4: Performance, Asset Cleanup & Network Efficiency (`NO-DATA-IMPACT`)

### Step 4.1 — Prune Unused `82 MB` Static Media & Convert Table Card PNGs to WebP
- **Finding IDs:** `F-24`
- **Change:** Confirm via codebase reference scan + **Owner Decision 4** that unreferenced `.mp4` videos and unused PNG duplicates in `public/images/` and `images/` are safe to remove/archive outside deploy directory; convert active table card assets referenced by `TableCard.tsx:174-175` into `<150 KB` WebP (`<picture>`/WebP src) so `dist/` drops from `83.45 MB` toward `< 5 MB`.
- **Files touched:** `public/images/*`, `images/*` (archived/removed), `src/features/tables/TableCard.tsx`, `public/sw.js`
- **Risk:** Low (visually verify every active icon, logo, and table photo loads with HTTP 200 in Edge after rebuild).
- **Dependencies:** Owner Decision 4.
- **Test proving the bug:** Baseline measurement `dist/` = `83.45 MB`, `public/` = `82.02 MB`, card PNG = `2.27 MB`.
- **Test proving no regression:** `npm run build` dist size check (`< 10 MB`), automated Edge image `naturalWidth > 0` check on all tabs (`0` 404 images).
- **Rollback method:** `git revert <commit>` restores original binary assets cleanly.
- **Data class:** `NO-DATA-IMPACT`

### Step 4.2 — Replace 4s Full-Table Polling with Event-Driven Realtime + Visibility Sync & Split Bundles
- **Finding IDs:** `F-09`, `F-24`, `F-08`
- **Change:**
  - Rely on Supabase Realtime push updates + visibility-change / reconnect reconciliation + slow fallback refresh (e.g., `60s` when Realtime healthy, `10s` only if WebSocket disconnected) + bounded date window / `limit` pagination on initial history fetches instead of downloading entire `bills`/`bookings` history every `4s`.
  - Code-split `recharts` & admin-only reports cleanly (`vite.config.ts` `manualChunks` / dynamic imports); close `BroadcastChannel` cleanly in `src/utils/receiptStorage.ts`.
- **Files touched:** `src/context/TableContext.tsx`, `src/context/BillingContext.tsx`, `src/context/CafeContext.tsx`, `src/context/CustomerContext.tsx`, `src/services/db.ts`, `vite.config.ts`, `src/utils/receiptStorage.ts`
- **Risk:** Medium — verify Realtime reconnect handles laptop sleep/wake cleanly without missed updates.
- **Dependencies:** Batch 3A Step 3A.1 (`DELETE` fix `F-10` must be live first!).
- **Test proving the bug:** `edge-dynamic-logged-in.json` measured `17` HTTP reqs in `4.5s` idle (`~3.8 req/s`).
- **Test proving no regression:** Re-run idle Edge audit asserting `< 2` steady-state background reqs/`10s` + Realtime sync smoke across 2 tabs + `npm run build` chunk check.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Batch 4 Checklists
- **Pre-deploy:** Verify Batch 3A Realtime delete fix (`F-10`) live; verify Owner Decision 4 approved.
- **Post-deploy:** Measure total transfer size on cold incognito load + check all Table/Login/PWA icons render (`0` broken images) + verify cross-tab Realtime table/bill sync.

---

## Batch 5: Code Quality, A11y, SEO & CI Pipeline (`NO-DATA-IMPACT`)

### Step 5.1 — Enable Reproducible Lint/Test Tooling, CI Gate & Eliminate `any` Suppression Debt
- **Finding IDs:** `F-25`
- **Change:** Add dev-only `vitest` + `eslint` + `@typescript-eslint/*` matching existing `.eslintrc.cjs`, wire `npm test` & `npm run lint` scripts in `package.json` using our `tests/` suite, add `.github/workflows/ci.yml` (`tsc`, `lint`, `test`, `build`), and replace `23` `: any`/`as any` casts & `2` `eslint-disable-next-line` comments with explicit types.
- **Files touched:** `package.json`, `.eslintrc.cjs`, `.github/workflows/ci.yml` (new), typed `src/**/*.ts(x)`.
- **Risk:** Low (`npm audit` dev-only ReDoS in `semver` can also be resolved alongside dev-only ESLint alignment if lockfile patch stays clean).
- **Dependencies:** Batches 2A, 3A, 4.
- **Test proving the bug:** Baseline lacked `eslint`/`vitest` executables & `.github/workflows`.
- **Test proving no regression:** `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build` all pass with exit 0 (`0` warnings if `--max-warnings=0`).
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Step 5.2 — WCAG Accessibility, Touch Targets, SEO Hygiene & Dead-Code Cleanup
- **Finding IDs:** `F-26`, `F-22`
- **Change:**
  - `index.html:6`: remove `user-scalable=no` and `maximum-scale=1.0` to restore pinch-zoom; add `public/robots.txt` (`Disallow: /` for private POS, per owner preference) and OpenGraph metadata; remove redundant `public/manifest.json` keeping single `public/manifest.webmanifest` with clean query-param shortcuts handled by `App.tsx`.
  - `PWAInstallPrompt.tsx:92-135`: enforce `min-h-[44px] min-w-[44px]` on `Install` and dismiss buttons.
  - `Modal.tsx:66-73`: add `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and basic keyboard Tab focus trap + focus restore on close.
  - Add `<label htmlFor>` / `aria-label` to all remaining unlabeled search/filter/numeric `<input>` controls flagged in Edge DOM audit.
  - Delete dead `src/types/user.types.ts` and consolidate duplicate `TCN_*.md` docs cleanly into `docs/` (`F-22`).
- **Files touched:** `index.html`, `public/robots.txt` (new), `public/manifest.json` (removed), `public/manifest.webmanifest`, `src/App.tsx`, `src/components/ui/PWAInstallPrompt.tsx`, `src/components/ui/Modal.tsx`, forms with unlabeled inputs, `src/types/user.types.ts` (removed), docs cleanup.
- **Risk:** Low.
- **Dependencies:** None (deployable independently at end).
- **Test proving the bug:** Edge DOM audit (`edge-dynamic-logged-in.json`) flagged `viewportMeta`, `smallBtns: 2`, and `unlabeledInputs: 1–3` across 5 screens.
- **Test proving no regression:** Re-run headless Edge accessibility/DOM audit verifying `smallBtns === 0`, `unlabeledInputs === 0`, zoom enabled, and `tests/03` `E2E-01..05` PASS.
- **Rollback method:** `git revert <commit>`.
- **Data class:** `NO-DATA-IMPACT`

### Batch 5 Checklists
- **Pre-deploy:** Verify CI workflow green on `audit/full-remediation` (`lint` + `tsc` + `test` + `build`).
- **Post-deploy:** Verify mobile pinch-zoom unlocked, PWA install banner prompt meets `44×44` tap sizing, keyboard Esc/Tab cycles cleanly inside modals, and manifest shortcut opens expected tab.

---

## Summary Decision & Approval Matrix

| Batch | Focus | Touches Live DB / Data? | Data Class | Ready to Run Upon Approval? |
|---|---|---|---|---|
| **Batch 0** | Owner DB backup, secret rotation, 5 decisions | Read-only export | `NO-DATA-IMPACT` | Manual (Owner action first) |
| **Batch 1** | Safety nets (logger, safe ErrorBoundary, health check) | No | `NO-DATA-IMPACT` | Yes |
| **Batch 2A** | Strip secret/fallback, kill `'admin123'` & `Clear All` bypass, CSP, stop pre-auth PII upload | Only confirm DB has bookings first | `NO-DATA-IMPACT` | After Batch 0.1–0.2 check |
| **Batch 2B** | Real Supabase Auth + role RLS + Edge Function & v2 SQL fixes | **YES** | **`DATA-AFFECTING`** | Needs Owner Decisions 1 & 3 + backup |
| **Batch 3A** | Realtime `DELETE`, Pause sync, `{ error }` queue, 404/polling storm, split revenue, wallet override order, IST dates, SW fallback | No | `NO-DATA-IMPACT` | Yes |
| **Batch 3B** | Additive columns, indexes, invoice sequence/unique index, atomic wallet RPC | **YES** | **`ADDITIVE-MIGRATION`** | Needs Owner Decision 1 + backup |
| **Batch 4** | Prune `82 MB` assets, WebP, event-driven Realtime, chunk split | No | `NO-DATA-IMPACT` | Needs Owner Decision 4 |
| **Batch 5** | ESLint/Vitest/CI, WCAG A11y (`44px`, labels, zoom, Modal ARIA), dead-code cleanup | No | `NO-DATA-IMPACT` | Yes |
