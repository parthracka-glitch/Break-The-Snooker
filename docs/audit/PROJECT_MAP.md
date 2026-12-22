# Phase 1: Project Architecture & Flow Map

> **Critical Architectural Finding:** This repository contains **two completely diverged database & backend architectures**. The live React SPA runs exclusively against the flat, unauthenticated `full_schema_setup.sql` + `0018` schema via direct PostgREST queries in `src/services/db.ts`. Meanwhile, `supabase/migrations/0001..0017`, all 8 `supabase/functions/*`, `supabase/seed.sql`, `supabase/tests/rls_and_billing.sql`, `.eslintrc.cjs`, `README.md`, and `docs/TCN_*.md` describe an unimplemented v2 normalized UUID architecture that does not exist in `src/`.

---

## 1. Tech Stack & Runtime Boundaries

- **Frontend:** React `18.3.1`, TypeScript `5.9.3` (`strict: true`, `include: ["src"]`), Vite `6.4.5`, Tailwind CSS `3.4.19`, `lucide-react` `0.468.0`, `recharts` `2.15.4`, `date-fns` `4.4.0`, `@supabase/supabase-js` `2.118.0`.
- **Entry Points:**
  - HTML shell: `index.html` -> loads `/src/main.tsx` + `/manifest.webmanifest`
  - Client bootstrap: `src/main.tsx` -> `<App />` + `/sw.js` (registered in HTTPS production only; unregistered on `localhost` / `127.0.0.1` / `5173`)
  - App shell & Providers: `src/App.tsx` -> `ErrorBoundary > ToastProvider > AuthProvider > TableProvider > CafeProvider > CustomerProvider > BillingProvider`
- **Navigation / UI Routes (No URL Router):**
  - Navigation is entirely React component state (`currentTab` in `src/App.tsx`, NOT synced to URL hash or path).
  - Tabs for **Staff & Admin**: `'floorplan'` (`Tables`), `'pos'` (`Café POS`), `'bookings'` (`Bookings`), `'history'` (`Bills`), `'customers'` (`Customers`), `'reports'` (`Reports & Analytics`), `'settings'` (`Printer & UPI` -> wait `SidebarNav` gates `reports`, `usage`, `tablestudio`, `menustudio`, `settings`, `security`, `database` on `isAdmin`, see Section 3).
  - Notice `public/manifest.webmanifest` defines PWA shortcuts `/#tables`, `/#pos`, `/#bookings`, `/#history` which `App.tsx` ignores.
- **Middleware / Edge / Backend:**
  - Live client uses **no custom API server and no Edge Functions**. All reads/writes go straight from browser `@supabase/supabase-js` to PostgREST (`rest/v1/*`) + Supabase Realtime (`realtime/v1`).
  - Orphaned Deno Edge Functions live in `supabase/functions/{admin-create-staff,payments-create-order,payments-refund,payments-verify,payments-webhook,public-booking-create,public-booking-status,public-booking-submit-utr}/index.ts` (none called by `src/`).

---

## 2. Database Schema Comparison (Active vs Orphaned)

### Active Live Schema (`supabase/full_schema_setup.sql` + `0018_editable_bills_updated_at.sql`)

All primary keys are `text`. RLS is enabled on every table **with anonymous `FOR ALL TO public USING (true) WITH CHECK (true)` policies** (`full_schema_setup.sql:210-229`). Note `supabase/full_schema_setup.sql` enables Realtime on `game_tables`, `game_sessions`, `bookings`, `bills`, `customers`, `orders`.

| Table | Purpose | Important Drift vs `src/services/db.ts` |
|---|---|---|
| `game_tables` | Pool/Snooker tables & rates | `syncTable()` omits `short_code`, `location_zone`, `current_session_id`, `rate_per_minute`, `min_minutes`; `full_schema_setup.sql` lacks `rate_per_minute` column completely! |
| `game_sessions` | Table sessions & soft deletes | Maps cafe items + pause/deletion metadata inside `notes` JSON string; `bills`/`sessions` rely on `date.now()` IDs |
| `bookings` | Advance reservations + legacy imported venue games | No uniqueness/overlap exclusion constraint; `TableContext` re-seeds 262 static `INITIAL_BOOKINGS` with real phones whenever remote returns `[]` |
| `bills` | Settled table/cafe/manual bills | Packs `splitDetails`, `editHistory`, `paymentStatus`, `deletedAt`, `deletedBy`, `deleteReason`, `tableChargeSnapshot`, etc. inside `discount_reason` JSON string; `updated_at` added later via `0018` |
| `customers` | CRM + wallet + loyalty points | No `UNIQUE` constraint on `phone`; wallet deductions happen non-atomically in client React state before `setBills` |
| `orders` | Cafe orders **+ Sentinel Menu Config** | Overloaded table: stores cafe orders **and** sentinel row `id='__TCN_MENU_CONFIG__'` carrying entire JSON menu catalog in `items` JSONB |

### Orphaned Unused Schema (`supabase/migrations/0001..0017`)
- Normalized `uuid` schema (`branches`, `profiles`, `sessions`, `session_segments`, `session_pauses`, `rate_rules`, `bill_payments`, `discount_requests`, `payments`, `payment_events`, `refunds`, `auth_events`, `audit_log`, `op_log`, `pin_attempts`) + `pg_cron` (`0011`) + RLS (`0010`, `0017`). Never queried by `src/`.

---

## 3. Auth, Roles, Permissions & Environment Variables

- **Authentication Mechanism (`src/context/AuthContext.tsx`):**
  - Purely client-side PIN/credential check backed by `localStorage` (`tcn_terminal_pins` defaulting to `{ admin: '8888', staff: '1234' }`) and `sessionStorage` + `localStorage` (`tcn_current_user`).
  - **Hardcoded credential bypasses** in `loginWithCredentials`: accepts username/PIN `'admin'`/`'admin123'` or `'staff'`/`currentPins.staff`.
  - No server session, JWT, or Postgres role verification exists at runtime. An unauthenticated HTTP client holding the hardcoded Supabase anon key has full `SELECT/INSERT/UPDATE/DELETE` access to all tables.
  - Role UI gating: `SidebarNav.tsx` hides Admin views (`reports`, `usage`, `tablestudio`, `menustudio`, `settings`, `security`, `database`) for `staff`. Staff CAN open `EditBillModal` (modifies amount/items/timestamps without PIN) and `TransactionHistory` `Clear All` button (`deleteBillsBeforeDate`? Actually `clearAllBills`!).
- **Environment Variable Names Found Across Repo:**
  - Active frontend (`src/services/supabaseClient.ts`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, overridden dynamically by `localStorage` keys `tcn_live_db_url` & `tcn_live_db_key`, falling back to hardcoded prod `DEFAULT_SUPABASE_URL` & `DEFAULT_SUPABASE_ANON_KEY`.
  - `.env.local` (inspected safely, masked): contains `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
  - `.env.example`: also lists `VITE_VENUE_NAME`, `VITE_UPI_ID`, `VITE_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`.
  - Edge functions (unused): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `MOCK_GATEWAY_SECRET`, `TURNSTILE_SECRET_KEY`, `VITE_PUBLIC_UPI_ID`, `VITE_PUBLIC_PAYEE_NAME`.

---

## 4. Logging, Monitoring, Builds & Existing Tests

- **Logging / Monitoring:** `console.warn` / `console.error` only in client catches; many Supabase write/delete calls omit `{ error }` checking completely. Zero error tracker (Sentry/LogRocket), zero structured audit trail, zero `/health` endpoint.
- **Build / CI / Deploy:** No `.github/workflows/` CI files exist. Build command `npm run build` (`tsc --noEmit && vite build`). Note `package.json` defines NO `lint` or `test` scripts.
- **Existing Tests:** **Zero executable automated tests** in `src/`. Only orphaned SQL test file `supabase/tests/rls_and_billing.sql` targeting the unused normalized schema.

---

## 5. End-to-End Critical Flows (Actual Implementation)

1. **App Startup & Sync (`TableContext`, `CafeContext`, `CustomerContext`, `BillingContext`):**
   `Mount` -> loads `localStorage` -> immediately runs initial cloud `fetch*()` + starts **4 independent 4-second `setInterval` full-table polls** + opens Supabase Realtime channels (`initRealtimeSubscription`) + BroadcastChannel (`tcn_receipt_updates`). Every remote poll in `TableContext`, `CafeContext`, `CustomerContext` directly overwrites state, while `BillingContext`'s `useEffect([bookings])` re-runs its setup + fetch whenever `bookings` updates.
2. **Start Session (`StartSessionDialog` -> `TableContext.startSession` -> `dbService`):**
   Validates non-occupied table locally -> matches customer by phone (empty phone `"" === ""` collision risk) -> creates `sess_${Date.now()}` -> updates React state & `localStorage` -> fires `dbService.syncSession(newSession)` **without awaiting/checking errors** + calls `dbService.syncTable(updatedTable)` (dropping `currentSessionId`, `ratePerMinute`, `minMinutes`, `shortCode`, `locationZone`).
3. **Pause / Resume Session (`TableCard` -> `TableContext.pauseSession`/`resumeSession`):**
   Updates React `tables` + `sessions` -> saves to `localStorage` -> calls `dbService.syncSession(...)` **but NEVER calls `dbService.syncTable(...)`**. Within <=4s, `fetchTables()` poll overwrites table status back to remote stale status!
4. **Stop & Settle Table Bill (`TableCard` -> `SettleBillModal` -> `BillingContext.settleTableBill`):**
   `TableCard` calls `pauseSession(table.id)` on opening modal -> `SettleBillModal` recalculates duration via `calculateSessionCharge` (no 15-min block rounding!) -> user chooses Cash/UPI/Card/Split/Wallet, optional discount (Admin PIN prompt in UI only) -> `settleTableBill` generates `bill_${Date.now()}` & invoice `#TCN-2026-${bills.length + 1045}` -> deducts wallet non-atomically BEFORE `endSession` -> saves state & fires `dbService.syncBill` (does NOT await failure before closing modal/showing receipt).
5. **Standalone Cafe POS (`OrderCart` -> `SettleCafeBillModal` -> `CafeContext.createOrder` + `BillingContext.settleStandaloneCafeBill`):**
   Creates `ord_${Date.now()}` -> deducts wallet (if chosen) -> generates `bill_${Date.now()}` -> fires background syncs.
6. **Bookings (`BookingManager` -> `TableContext.addBooking` / `clearAllBookings`):**
   Uses UTC `new Date().toISOString().split('T')[0]` default -> checks overlap against local `bookings` array only -> `clearAllBookings` clears React state while `useEffect([bookings])` skips writing `[]` to `localStorage`; if remote is empty, next load re-seeds all `262` static records from `ALL_VENUE_BOOKINGS` and pushes them to Supabase!
7. **Reports & Charts (`DashboardOverview` / `DashboardAnalyticsCharts` / `RevenueReports`):**
   Reads in-memory `bills`/`sessions`/`bookings` -> `DashboardAnalyticsCharts` slices ISO UTC strings (`.split('T')[0]`), mis-bucketing IST `00:00–05:29` transactions by 1 day -> `RevenueReports` overall totals ignore `split` payments while daily breakdown includes them.
