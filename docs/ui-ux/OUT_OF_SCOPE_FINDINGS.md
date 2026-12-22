# Out-of-Scope Findings (Non-UI Bugs, Data, Auth & Architecture)

> **Rule 6 Compliance:** During the Phase 1–2 code study, the following **non-UI bugs and architectural risks** were discovered with direct file/line evidence. **NONE of these will be touched in the UI-only redesign** (`ui-ux/redesign`), unless explicitly moved into scope under **NEEDS APPROVAL**.

---

## OOS-01 · False `"Live connected" / "Synced"` Status on Database HTTP 500 or Network Exceptions
- **Category:** Reliability / Error Handling / Live-Ops Data Trust
- **Confidence:** **CONFIRMED** (observed in `error500__dashboard__390x844.png` under simulated Supabase HTTP `500` injection!)
- **Evidence:** `src/services/db.ts:613-648`
  ```ts
  if (error) {
    console.warn('[DB Sync] Fetch tables deferred:', error.message);
    notifyStatus('connected', 'Live connected'); // <-- reports connected on DB error!
    return null;
  }
  ...
  } catch (e) {
    console.warn('[DB Sync] Tables fetch exception:', e);
    notifyStatus('connected', 'Using cached tables'); // <-- reports connected on exception!
    return null;
  }
  ```
- **Impact:** When Supabase is down, misconfigured, or returning HTTP 500, `SystemHeader` renders a bright green **`Synced`** pill, misleading floor staff into believing multi-terminal sync is healthy.
- **Note for Owner:** Kept untouched per UI-only boundary. Flagged under `NEEDS APPROVAL` to surface `offline` / `error` status cleanly.

## OOS-02 · Header Active Table Badge Excludes `paused` Tables
- **Category:** Business Logic / Telemetry Mismatch
- **Confidence:** **CONFIRMED**
- **Evidence:** `src/components/layout/SystemHeader.tsx:144` vs `src/features/dashboard/DashboardOverview.tsx:57`
  - `SystemHeader.tsx:144`: `const occupiedCount = tables.filter((t) => t.status === 'occupied').length;` (`2 / 7 Active`)
  - `DashboardOverview.tsx:57`: `const occupiedTables = tables.filter((t) => t.status === 'occupied' || t.status === 'paused');` (`3 / 7`)
- **Impact:** Conflicting numbers (`2 / 7 Active` in top bar vs `3 / 7` active KPI below it) whenever any game is paused.
- **Note:** Flagged under `NEEDS APPROVAL` as a 1-line logic alignment (`t.status === 'occupied' || t.status === 'paused'`).

## OOS-03 · Analytics & Cloth-Care Tracker Hardcode Original 6 Tables (`tbl_p1..tbl_s3`)
- **Category:** Functional Bug / Scalability Limit
- **Confidence:** **CONFIRMED**
- **Evidence:**
  - `src/features/dashboard/AdminTableUsageTracker.tsx:382,405,420,423`: displays hardcoded `"Across all 6 tables"`, `"of 6"`, `"{ironedTablesCount} / 6"`, `ironedTablesCount === 6`.
  - `src/features/dashboard/DashboardAnalyticsCharts.tsx:156-165,387`: hardcodes `6` entries `{ id: 'tbl_p1' ... tbl_s3 }` and `"All 6 Tables"` button label, excluding tables added via `TableStudio` (e.g., 7th `"Championship Snooker 1"` table!).
- **Impact:** Newly created tables in `TableStudio` are omitted from individual usage bar charts and distort ironing denominator calculations (`7/6` possible if all ironed!).

## OOS-04 · Missing Admin Guard on `deleteCustomer` & State-Updater Side Effects in `CustomerContext`
- **Category:** Security / React Concurrency Bug
- **Confidence:** **LIKELY** (static inspection)
- **Evidence:** `src/context/CustomerContext.tsx:192-277`
  - `clearAllCustomers` (`line 272`) checks `if (!isAdmin) return;`, whereas `deleteCustomer` (`lines 262-269`) has **no `isAdmin` check**.
  - `topUpWallet` (`lines 201-221`) and `deductWallet` (`lines 236-257`) call `setWalletTransactions(...)` and `dbService.syncCustomer(...)` **inside** `setCustomers((prev) => ...)` functional updater (unsafe under React StrictMode double-invocation — can duplicate wallet ledger entries!).

## OOS-05 · Client-Side PIN Authentication, Default Hardcoded PINs & Dynamic Credential Override
- **Category:** Security / Auth Architecture
- **Confidence:** **LIKELY** (static inspection)
- **Evidence:**
  - `src/context/AuthContext.tsx:7-9,15-16`: Defaults `admin: '8888'`, `staff: '1234'` stored in `localStorage` (`tcn_terminal_pins`); `LoginScreen` validates PIN purely client-side without Supabase Auth JWTs/RLS role claims.
  - `src/features/admin/DatabaseSettings.tsx:31-32` & `src/services/supabaseClient.ts`: reads/stores Supabase project URL & anon key in `localStorage` (`tcn_live_db_url`, `tcn_live_db_key`), allowing client-side terminal redirection.

## OOS-06 · Non-Atomic Client-Side Sequential Invoice Counter (`F-15` Pre-Existing Finding)
- **Category:** Data Integrity / Race Condition
- **Confidence:** **LIKELY** (documented in `tests/04-uiux-principles-audit.test.mjs`)
- **Evidence:** `src/context/BillingContext.tsx` generates `INV-YYYY-XXXX` in client state from current loaded bills (`max + 1`). Concurrent billing on two terminals offline or simultaneously can collide on the same invoice number before Postgres insert/upsert.

## OOS-07 · Sentinel Menu Config Row Relies Solely on Server Filter in `fetchOrders`
- **Category:** Data Integrity / Edge Defense
- **Confidence:** **CONFIRMED** (triggered in mock baseline `empty__kitchen`)
- **Evidence:** `src/services/db.ts:715-725` filters `.neq('id', '__TCN_MENU_CONFIG__')` at the PostgREST query level, but client-side `mapRowToOrder` / `fetchOrders` return array does not defensively strip `row.id === '__TCN_MENU_CONFIG__'`. If an offline cache or proxy returns it, `"All Tickets"` increments by `1`.

## OOS-08 · PRD / TRD / DESIGN Documentation Drift
- **Category:** Architecture / Documentation
- **Confidence:** **CONFIRMED**
- **Evidence:** `TCN_PRD.md`, `TCN_TRD.md`, and `TCN_DESIGN.md` specify a unimplemented v2 architecture (React Router `/staff/*` `/admin/*`, TanStack Query, Zustand, Dexie, Supabase RPCs, Google OAuth, `#0B5CFF` Zoom palette), completely out of sync with the running v1 codebase.
