# Phase 1: Coverage Proof & First-Party File Manifest

**Audit Branch:** `audit/full-remediation` (baseline tag `audit-baseline` @ `2795548`)  
**Total Git-Tracked Files:** `236`  
**First-Party Text / Source / Config / Docs Scope:** `130` files (`130 / 130 READ-FULL = 100.0%`)  
**Excluded Tracked Files:** `106` (lockfile, vendored agent skill bundle, binary image/video media)  
**Excluded Ignored/Generated Directories:** `node_modules/`, `dist/`, `.env.local` (inspected safely masked in `BASELINE.md`), `supabase/.temp/` (`cli-latest`), `docs/audit/` (audit outputs)

---

## 1. Explicit Exclusions List (106 Tracked + Generated/Local)

| Category | Count | Exact Scope | Reason for Exclusion |
|---|---:|---|---|
| Lockfile | 1 | `package-lock.json` (114,542 bytes) | Dependency resolution lockfile; inspected via `npm ls` / `npm audit` |
| Vendored / Tooling Skills | 58 | `.agents/skills/**` (`apple-ui-design`, `gsap-*`, `taste-skill`) | Third-party AI skill library/assets, not runtime application code |
| Root Binary Media | 12 | `images/*` (`.png`, `.jpg`, `.jpeg`, `18,395,292 bytes` / `17.54 MB` total) | Static binary images |
| Public Icons & Binary Media | 35 | `public/apple-touch-icon.png`, `public/pool-table.png`, `public/icons/*.png`, `public/images/*` (incl. `Billiards_commercial_video_scrip…_1080p_20261024012131.mp4` + 10 more `.mp4`s + `.png`/`.jpg`/`.jpeg`; `public/` total `86,007,820 bytes` / `82.02 MB`) | Static binary images & videos (only asset presence/sizes measured) |
| Ignored Build / Env / Audit | — | `dist/` (`83.45 MB`), `node_modules/`, `.env.local`, `supabase/.temp/cli-latest`, `docs/audit/**` | Build artifacts, installed packages, local secret env (verified masked), audit workspace |

---

## 2. Complete First-Party File Manifest (130 / 130 `READ-FULL`)

### A. Root Config, Scripts, Public PWA & Docs (26 files)

| # | Path | LOC | One-Line Verified Purpose | Status |
|---|---|---:|---|---|
| 1 | `.agents/mcp_config.json` | 10 | Local MCP server wrapper config containing hardcoded `21st_sk_*` API key passed to `scripts/mcp-21st.cjs` | `READ-FULL` |
| 2 | `.env.example` | 30 | Documents optional Vite Supabase, branding/UPI, Turnstile, and Edge Function env vars | `READ-FULL` |
| 3 | `.eslintrc.cjs` | 69 | Legacy ESLint rules targeting nonexistent `src/lib/supabase.ts`, `src/pages/**`, `src/stores/**` | `READ-FULL` |
| 4 | `.gitignore` | 39 | Git ignore rules excluding `node_modules`, `dist`, `.env*` (keeping `.env.example`), `.vercel` | `READ-FULL` |
| 5 | `README.md` | 81 | Stale documentation claiming TanStack Query, Zustand, Workbox PWA, Vitest `102/102`, and Razorpay integration | `READ-FULL` |
| 6 | `TCN_DESIGN.md` | 354 | Root design system spec (byte-identical SHA-256 to `docs/TCN_DESIGN.md`); Zoom-based tokens & layouts | `READ-FULL` |
| 7 | `TCN_PRD.md` | 289 | Root PRD v1.0 (byte-identical SHA-256 to `docs/TCN_PRD.md`); L1-L8 layer model & traces | `READ-FULL` |
| 8 | `TCN_TRD.md` | 374 | Root TRD v1.0 (byte-identical SHA-256 to `docs/TCN_TRD.md`); normalized RPC + pgTAP architecture spec | `READ-FULL` |
| 9 | `components.json` | 22 | shadcn/ui CLI metadata referencing CSS variables (`src/styles/index.css`) and Tailwind config | `READ-FULL` |
| 10 | `docs/BLOCKERS.md` | 5 | Blank blockers template from spec-first build workflow | `READ-FULL` |
| 11 | `docs/DECISIONS.md` | 12 | Records decision to reuse Google OAuth for owner login + placeholder admin email seeding | `READ-FULL` |
| 12 | `docs/PROGRESS.md` | 155 | Spec-first build ledger (Phase 1–13) referencing normalized schema & nonexistent Vitest/Playwright suite | `READ-FULL` |
| 13 | `docs/TCN_ADDENDUM.md` | 459 | Addendum v1.0 spec for Payment Gateway (`payments`), Customer Accounts, and `auth_events` audit | `READ-FULL` |
| 14 | `docs/TCN_DESIGN.md` | 354 | Design system tokens, typography, component specs, and wireframe layouts | `READ-FULL` |
| 15 | `docs/TCN_PRD.md` | 289 | Product Requirements Document defining Admin/Staff/Public roles, 15m block billing, and action traces | `READ-FULL` |
| 16 | `docs/TCN_TRD.md` | 374 | Technical Requirements Document specifying React Router, TanStack Query, Zustand, Dexie, and SQL RPCs | `READ-FULL` |
| 17 | `favicon.svg` | 7 | Root SVG vector icon (`#08080A` tile with white/slate Q mark) | `READ-FULL` |
| 18 | `index.html` | 37 | SPA HTML shell disabling pinch zoom (`user-scalable=no, maximum-scale=1.0`), loading Inter/Jakarta fonts | `READ-FULL` |
| 19 | `package.json` | 32 | Vite + React 18 + TypeScript + Recharts + Supabase JS deps; defines `dev`, `build`, `preview` only | `READ-FULL` |
| 20 | `postcss.config.js` | 6 | PostCSS plugin setup (`tailwindcss`, `autoprefixer`) | `READ-FULL` |
| 21 | `public/favicon.svg` | 7 | Duplicate public SVG favicon served at `/favicon.svg` | `READ-FULL` |
| 22 | `public/manifest.json` | 59 | Duplicate PWA web manifest using hash shortcuts (`/#tables`, `/#pos`) and portrait orientation | `READ-FULL` |
| 23 | `public/manifest.webmanifest` | 59 | Byte-identical duplicate PWA web manifest referenced by `index.html` and precached by `sw.js` | `READ-FULL` |
| 24 | `public/sw.js` | 112 | Hand-rolled Service Worker with network-first nav, SW cache bug returning `undefined` in `.catch()` | `READ-FULL` |
| 25 | `scripts/generate_icons.py` | 127 | Offline Python Pillow script generating PNG icons with hardcoded `e:/The-Q-Nation/` Windows paths | `READ-FULL` |
| 26 | `scripts/mcp-21st.cjs` | 47 | Helper Node wrapper executing `@21st-dev/magic` with fallback hardcoded `21st_sk_*` API key | `READ-FULL` |

### B. Application Core, Styles, Types, Static Data, Utils & Hooks (27 files)

| # | Path | LOC | One-Line Verified Purpose | Status |
|---|---|---:|---|---|
| 27 | `src/App.tsx` | 268 | Top-level SPA router using `useState` tab switching (`floorplan`/`pos`/`bookings`/`history`/admin tabs), Alt shortcuts, provider tree | `READ-FULL` |
| 28 | `src/main.tsx` | 50 | React 18 root mount (`StrictMode`), unregisters SW in dev/localhost, registers `/sw.js` on HTTPS prod | `READ-FULL` |
| 29 | `src/styles/index.css` | 159 | Tailwind base/utilities, slate-dark + obsidian theme styles, iOS `16px` input zoom guard, print utilities | `READ-FULL` |
| 30 | `src/vite-env.d.ts` | 1 | Vite client type reference (`/// <reference types="vite/client" />`) | `READ-FULL` |
| 31 | `src/types/auth.types.ts` | 36 | Defines `UserRole` (`admin`\|`staff`), `AuthUser`, `PinConfig`, `AuthContextType` | `READ-FULL` |
| 32 | `src/types/billing.types.ts` | 105 | Defines `PaymentMethod` (incl. `split` & `wallet`), `SplitPaymentDetails`, `BillRecord`, `BillingContextType` | `READ-FULL` |
| 33 | `src/types/cafe.types.ts` | 61 | Defines `MenuItem`, `MenuCategory`, `CartItem`, `CafeOrder`, `CafeContextType` | `READ-FULL` |
| 34 | `src/types/customer.types.ts` | 41 | Defines `Customer`, `MembershipTier` (`standard`\|`vip`\|`founder`), `CustomerContextType` | `READ-FULL` |
| 35 | `src/types/receipt.types.ts` | 33 | Defines `ReceiptSettings` shape (`venueName`, `upiId`, `qrDataUrl`, terms, tax/HSN placeholders) | `READ-FULL` |
| 36 | `src/types/table.types.ts` | 121 | Defines `TableConfig`, `TableSession`, `TableBooking`, `TableCafeItem`, `TableContextType` | `READ-FULL` |
| 37 | `src/types/user.types.ts` | 14 | Unused dead file defining `StaffRole` (`OWNER`\|`STAFF`) and `StaffUser` (never imported) | `READ-FULL` |
| 38 | `src/data/initialBookings.ts` | 3935 | Static array of `262` historical bookings containing unmasked customer names & real phone numbers | `READ-FULL` |
| 39 | `src/data/initialCustomers.ts` | 35 | Seed array of `3` sample customers (`Arjun Verma`, `Rohan Mehta`, `Vikram Singh`) with synthetic numbers | `READ-FULL` |
| 40 | `src/data/initialMenu.ts` | 127 | Default array of `14` cafe menu items (`snacks`, `beverages`, `meals`) and currency pricing | `READ-FULL` |
| 41 | `src/data/initialTables.ts` | 91 | Default `6` tables (`Pool 1-3` @ `150/hr`, `Snooker 1-3` @ `300/hr`, `minMinutes: 60`) + re-exports `ALL_VENUE_BOOKINGS` | `READ-FULL` |
| 42 | `src/data/mockBills.ts` | 4 | Exports empty `INITIAL_BILLS: BillRecord[] = []` constant | `READ-FULL` |
| 43 | `src/utils/exportBookings.ts` | 487 | Client CSV (with UTF-8 BOM, unescaped formula chars) and HTML/iframe PDF export generators for bookings | `READ-FULL` |
| 44 | `src/utils/formatters.ts` | 121 | `INR` currency formatting (`maximumFractionDigits: 0`), `HH:MM:SS` durations, local vs bill date string helpers | `READ-FULL` |
| 45 | `src/utils/printReceipt.ts` | 390 | Builds HTML receipt with `escapeHtml()` and prints via hidden iframe / fallback popup window | `READ-FULL` |
| 46 | `src/utils/receiptStorage.ts` | 46 | Loads/saves receipt settings to `localStorage` and broadcasts updates over unclosed `BroadcastChannel` | `READ-FULL` |
| 47 | `src/utils/storage.ts` | 129 | `localStorage` wrapper (`SCHEMA_VERSION = 'v4.1.0-clean-cafe-orders'`), quota swallow, reset/ironing helpers | `READ-FULL` |
| 48 | `src/utils/timer.ts` | 79 | Client-side elapsed timer + billing calculator (`Math.floor(seconds/60)` vs `minMinutes`, no 15-min block rounding) | `READ-FULL` |
| 49 | `src/hooks/useCustomerLookup.ts` | 235 | Memoized CRM aggregator joining `customers`, `bills`, active `sessions`, and `bookings` by normalized phone/name | `READ-FULL` |
| 50 | `src/services/supabaseClient.ts` | 134 | Creates Supabase JS client with **hardcoded prod project URL + anon key** fallback & `localStorage` override | `READ-FULL` |
| 51 | `src/services/db.ts` | 1311 | Direct PostgREST CRUD + Realtime subscriptions + `localStorage` offline queue for flat schema (`full_schema_setup.sql`) | `READ-FULL` |

### C. Contexts & Layout/UI Components (19 files — wait count: 6 contexts + 3 layout + 9 ui = 18; total B+C = 25+18 = 43 + 26 + 3 = ...)

*(Let's keep exact file groups sequentially; sum = 130)*

| # | Path | LOC | One-Line Verified Purpose | Status |
|---|---|---:|---|---|
| 52 | `src/context/AuthContext.tsx` | 211 | Client-only PIN auth (`admin: '8888'`, `staff: '1234'`) stored in `localStorage` + `sessionStorage`; hardcoded `'admin'`/`'staff'` bypasses | `READ-FULL` |
| 53 | `src/context/BillingContext.tsx` | 1006 | Manages bills/settlements/manual entries, polls `bills` every 4s, re-subscribes on every `bookings` change, reconciles bills | `READ-FULL` |
| 54 | `src/context/CafeContext.tsx` | 571 | Manages menu config (stored in `orders` row `__TCN_MENU_CONFIG__`) + cafe orders, 4s poll + Realtime | `READ-FULL` |
| 55 | `src/context/CustomerContext.tsx` | 266 | Manages CRM customers & wallet transactions (`deductWallet`/`addWalletBalance` async state), 4s poll + Realtime | `READ-FULL` |
| 56 | `src/context/TableContext.tsx` | 648 | Manages tables, active/history sessions, bookings; 4s polling overwriting local state & re-seeding empty remote bookings | `READ-FULL` |
| 57 | `src/context/ToastContext.tsx` | 160 | Global in-memory toast notification stack (`4000ms` auto-dismiss, undo action button support) | `READ-FULL` |
| 58 | `src/components/layout/MainLayout.tsx` | 130 | Outer responsive layout shell combining `SidebarNav`, `SystemHeader`, offline banner, mobile fixed header spacing | `READ-FULL` |
| 59 | `src/components/layout/SidebarNav.tsx` | 307 | Navigation drawer & bottom/side menu with role-restricted Admin tabs, pending badge, logout button | `READ-FULL` |
| 60 | `src/components/layout/SystemHeader.tsx` | 227 | Top bar with venue title, live clock (`setInterval 1000ms`), manual cloud sync button, user role badge | `READ-FULL` |
| 61 | `src/components/ui/AdminDeleteConfirmModal.tsx` | 176 | Reusable modal prompting for Admin PIN (`Default: 8888` hint shown!) + reason before soft-delete | `READ-FULL` |
| 62 | `src/components/ui/Badge.tsx` | 70 | Color-coded status/variant pill component (`success`, `warning`, `danger`, `info`, `neutral`) | `READ-FULL` |
| 63 | `src/components/ui/Button.tsx` | 56 | Styled button primitive supporting variants (`primary`, `secondary`, `danger`, `ghost`), loading spinner | `READ-FULL` |
| 64 | `src/components/ui/CustomerAutoSuggestInput.tsx` | 342 | Dropdown autocomplete combining CRM customers and billing history names/phones with keyboard navigation | `READ-FULL` |
| 65 | `src/components/ui/ErrorBoundary.tsx` | 148 | React class ErrorBoundary displaying full component stack (`errorInfo?.componentStack`) in UI with hard reload / cache clear | `READ-FULL` |
| 66 | `src/components/ui/Modal.tsx` | 92 | Portal-free overlay modal supporting Escape key and backdrop click (no focus trap or ARIA `aria-modal`) | `READ-FULL` |
| 67 | `src/components/ui/PWAInstallPrompt.tsx` | 144 | Captures `beforeinstallprompt` / iOS guide banner persisted in `localStorage` (`tcn_pwa_dismissed_v1`) | `READ-FULL` |
| 68 | `src/components/ui/SearchInput.tsx` | 42 | Controlled text input with search icon and clear button | `READ-FULL` |
| 69 | `src/components/ui/Skeleton.tsx` | 452 | Loading skeleton placeholders for dashboard, tables, menu, and history tables | `READ-FULL` |

### D. Feature Screens & Modals (27 files)

| # | Path | LOC | One-Line Verified Purpose | Status |
|---|---|---:|---|---|
| 70 | `src/features/auth/LoginScreen.tsx` | 221 | Staff/Admin credential + numeric PIN login screen (`localStorage` failed attempts? actually React state lockout) | `READ-FULL` |
| 71 | `src/features/admin/DatabaseSettings.tsx` | 296 | Admin panel exposing project ID `ruzdhrnltaftxtkgymtk`, editable Supabase URL/anon key in `localStorage`, raw reset tools | `READ-FULL` |
| 72 | `src/features/admin/ReceiptSettings.tsx` | 493 | Admin UI editing receipt branding, UPI VPA, base64 QR upload, footer terms stored in `localStorage` | `READ-FULL` |
| 73 | `src/features/admin/SecuritySettings.tsx` | 468 | Displays & updates `admin`/`staff` plaintext PINs in `localStorage`, plus one-click reset to `8888`/`1234` | `READ-FULL` |
| 74 | `src/features/billing/EditBillAmountModal.tsx` | 239 | Modal allowing staff/admin to override bill total after entering `pins.admin` (`Default: 8888` shown in UI) | `READ-FULL` |
| 75 | `src/features/billing/EditBillModal.tsx` | 1023 | Full invoice editor adjusting customer, items, table mins, payment method/split details, timestamps WITHOUT Admin PIN | `READ-FULL` |
| 76 | `src/features/billing/InvoiceReceipt.tsx` | 329 | Printable modal receipt + WhatsApp share link (`wa.me/91...`) + iframe PDF print + amount editor trigger | `READ-FULL` |
| 77 | `src/features/billing/ManualNotebookEntryModal.tsx` | 657 | Backdated/manual ledger bill entry form using UTC `.toISOString().split('T')[0]` default date & `bills.length` bill number | `READ-FULL` |
| 78 | `src/features/billing/SettleBillModal.tsx` | 913 | Table session settlement modal with live fee estimate, cafe edits, discount/PIN (`Default: 8888` hint), split/wallet pay, UPI QR | `READ-FULL` |
| 79 | `src/features/billing/TransactionHistory.tsx` | 439 | Filterable ledger of paid/soft-deleted/manual bills with `EditBillModal`, `Clear All` (no admin check), and soft delete | `READ-FULL` |
| 80 | `src/features/cafe/CafeMenuStudio.tsx` | 626 | Admin CRUD for menu categories/items synced to sentinel `orders` row `__TCN_MENU_CONFIG__` | `READ-FULL` |
| 81 | `src/features/cafe/CafePOS.tsx` | 282 | Standalone & table-linked cafe order screen with `MenuCatalog`, `OrderCart`, and `KitchenOrdersView` toggle | `READ-FULL` |
| 82 | `src/features/cafe/KitchenOrdersView.tsx` | 296 | Queue displaying pending/served cafe orders with mark-served, settle, edit, and soft-delete (Admin PIN modal) | `READ-FULL` |
| 83 | `src/features/cafe/MenuCatalog.tsx` | 392 | Category-filtered menu item selector grid with search and cart add triggers | `READ-FULL` |
| 84 | `src/features/cafe/OrderCart.tsx` | 371 | Active order cart assigning items to an occupied/paused table OR triggering standalone `SettleCafeBillModal` | `READ-FULL` |
| 85 | `src/features/cafe/SettleCafeBillModal.tsx` | 555 | Standalone cafe bill settlement modal (Cash/UPI/Card/Split/Wallet) with discount toggle & auto-receipt | `READ-FULL` |
| 86 | `src/features/crm/CustomerDetailModal.tsx` | 168 | CRM drill-down modal displaying customer profile, wallet top-up, loyalty points, and past transactions | `READ-FULL` |
| 87 | `src/features/crm/CustomerList.tsx` | 425 | Customer CRM table with add/edit modal, wallet recharge, membership tier filtering | `READ-FULL` |
| 88 | `src/features/dashboard/AdminTableUsageTracker.tsx` | 807 | Detailed table utilization log reconstructing usage across `bills`, `sessions`, and `bookings` | `READ-FULL` |
| 89 | `src/features/dashboard/DashboardAnalyticsCharts.tsx` | 488 | Recharts daily revenue/table charts with UTC `.toISOString().split('T')[0]` bucketing off-by-1-day in IST | `READ-FULL` |
| 90 | `src/features/dashboard/DashboardOverview.tsx` | 484 | Owner overview KPIs (`Today` vs comparison), live table strip, recent transactions, embeds `DashboardAnalyticsCharts` | `READ-FULL` |
| 91 | `src/features/reports/RevenueReports.tsx` | 750 | Revenue & payment breakdown UI whose overall totals ignore `paymentMethod === 'split'` while daily breakdown includes it | `READ-FULL` |
| 92 | `src/features/tables/BookingManager.tsx` | 792 | Reservations & ledger bookings view with UTC default date, overlap checks (client-only), check-in, CSV/PDF export, clear all | `READ-FULL` |
| 93 | `src/features/tables/StartSessionDialog.tsx` | 175 | Modal starting a session on a free table with customer auto-suggest (`"" === ""` phone match hazard) & optional pre-booking | `READ-FULL` |
| 94 | `src/features/tables/TableCafeItemsModal.tsx` | 432 | Quick modal to attach/remove/adjust cafe items on an active table session | `READ-FULL` |
| 95 | `src/features/tables/TableCard.tsx` | 432 | Floor table tile showing 1s ticking elapsed timer, estimated charge, cafe total, pause/resume/transfer/settle triggers | `READ-FULL` |
| 96 | `src/features/tables/TableFloorPlan.tsx` | 172 | Responsive grid rendering Pool & Snooker `TableCard`s with status summary & click dispatch | `READ-FULL` |
| 97 | `src/features/tables/TableStudio.tsx` | 633 | Admin CRUD for tables (`ratePerHour`, `ratePerMinute`, `minMinutes`, `shortCode`, `locationZone`) whose fields `syncTable` drops | `READ-FULL` |
| 98 | `src/features/tables/TransferTableModal.tsx` | 127 | Modal transferring an active session between tables (keeps source `hourlyRateSnapshot` or optional rate switch check) | `READ-FULL` |

### E. Supabase Schemas, Migrations, Edge Functions & Tests (32 files — wait let's check numbering: 98 above + 29 = 127? Let's count exact rows!)

Wait: let's check our row count!
Section A has 26 rows (#1..26). Note `file-loc.txt` had 27 before `src/App.tsx`, minus excluded `.mp4` = 26!
Section B (`src/App.tsx` #27 to `src/services/db.ts` #51): 25 rows (`27..51`).
Section C (`src/context/AuthContext.tsx` #52 to `src/components/ui/Skeleton.tsx` #69): 18 rows (`52..69`).
Section D (`src/features/auth/LoginScreen.tsx` #70 to `src/features/tables/TransferTableModal.tsx` #98): 29 rows (`70..98`)! (Notice in `file-loc.txt`, `src/App.tsx` is line 28 and `TransferTableModal.tsx` is line 80... wait lines 28..99 is 72 files: 27..98 = 72! Let's verify: `26 + 72 = 98`!
Then remaining files in `file-loc.txt` are lines 100..131 = 32 files (`99..130`):
- `supabase/full_schema_setup.sql` (1)
- `supabase/functions/*` (8)
- `supabase/migrations/0001..0018` (18)
- `supabase/seed.sql` (1)
- `supabase/tests/rls_and_billing.sql` (1)
- `tailwind.config.js`, `tsconfig.json`, `vite.config.ts` (3)
`1 + 8 + 18 + 1 + 1 + 3 = 32`!
`98 + 32 = 130`! Exact match! Let's list all 32 cleanly below!

| # | Path | LOC | One-Line Verified Purpose | Status |
|---|---|---:|---|---|
| 99 | `supabase/full_schema_setup.sql` | 241 | Active flat `text`-ID schema (`game_tables`, `game_sessions`, `bookings`, `bills`, `customers`, `orders`) with `USING (true)` open `public` RLS | `READ-FULL` |
| 100 | `supabase/functions/admin-create-staff/index.ts` | 149 | Deno Edge Function creating/toggling/resetting `@tcn.local` staff Auth users (Admin JWT checked; wildcard CORS `*`) | `READ-FULL` |
| 101 | `supabase/functions/payments-create-order/index.ts` | 132 | Deno Edge Function creating Razorpay/mock/UPI payment orders via service role **without caller auth check** | `READ-FULL` |
| 102 | `supabase/functions/payments-refund/index.ts` | 102 | Deno Edge Function issuing gateway refunds & calling `rpc_process_refund` via service role **without caller auth check** | `READ-FULL` |
| 103 | `supabase/functions/payments-verify/index.ts` | 106 | Deno Edge Function verifying Razorpay/mock signatures (weak fallback if no signature) **without caller auth check** | `READ-FULL` |
| 104 | `supabase/functions/payments-webhook/index.ts` | 150 | Deno webhook handler allowing forged mock capture whenever signature headers are omitted | `READ-FULL` |
| 105 | `supabase/functions/public-booking-create/index.ts` | 106 | Public booking Edge Function; in-memory Map rate limiter; bypasses Turnstile if `turnstileToken` is omitted | `READ-FULL` |
| 106 | `supabase/functions/public-booking-status/index.ts` | 49 | Public booking status lookup proxy calling `rpc_public_booking_status` with service role | `READ-FULL` |
| 107 | `supabase/functions/public-booking-submit-utr/index.ts` | 49 | Public UTR submission proxy calling `rpc_submit_public_utr` with service role | `READ-FULL` |
| 108 | `supabase/migrations/0001_extensions_enums.sql` | 91 | Orphaned normalized TRD schema: Postgres extensions (`pgcrypto`, `btree_gist`, `pg_cron`) & 15 domain enums | `READ-FULL` |
| 109 | `supabase/migrations/0002_core_tables.sql` | 91 | Orphaned normalized TRD schema: `branches`, `profiles`, `game_tables`, `rate_rules`, `customers`, memberships, ledger | `READ-FULL` |
| 110 | `supabase/migrations/0003_ops_tables.sql` | 240 | Orphaned normalized TRD schema: `sessions`, `bookings` (GiST excl.), `bills`, `op_log` (`rpc`/`result` NOT NULL) | `READ-FULL` |
| 111 | `supabase/migrations/0004_helpers.sql` | 361 | Orphaned TRD SQL helpers: `fn_role`, `fn_is_admin`, `fn_resolve_rate`, 15m-block `fn_compute_table_charge` | `READ-FULL` |
| 112 | `supabase/migrations/0005_rpc_sessions.sql` | 549 | Orphaned TRD session RPCs (`rpc_start_session`, `pause`, `resume`, `transfer`, `stop` + audit triggers) | `READ-FULL` |
| 113 | `supabase/migrations/0006_rpc_orders_bills.sql` | 387 | Orphaned TRD order/bill RPCs (`op_log` insert bug referencing nonexistent `response` column vs `result`) | `READ-FULL` |
| 114 | `supabase/migrations/0007_rpc_discounts_memberships.sql` | 601 | Orphaned TRD discount PIN/approval + membership/points adjustment RPCs | `READ-FULL` |
| 115 | `supabase/migrations/0008_rpc_bookings.sql` | 738 | Orphaned TRD booking lifecycle + alert generation + auto-expiry functions | `READ-FULL` |
| 116 | `supabase/migrations/0009_rpc_admin_reports.sql` | 306 | Orphaned TRD admin reports + maintenance/claim RPCs (column bugs e.g. `b.paid_at`, `s.started_at`) | `READ-FULL` |
| 117 | `supabase/migrations/0010_rls.sql` | 211 | Orphaned TRD Row Level Security policies restricting tables to authenticated admin/staff roles | `READ-FULL` |
| 118 | `supabase/migrations/0011_cron.sql` | 34 | Orphaned `pg_cron` schedules for alerts, booking expiry, and log pruning | `READ-FULL` |
| 119 | `supabase/migrations/0012_realtime.sql` | 25 | Orphaned publication statements adding normalized tables to `supabase_realtime` | `READ-FULL` |
| 120 | `supabase/migrations/0013_payments_schema.sql` | 84 | Orphaned Addendum schema: `payments`, `payment_events`, `refunds` tables & enums | `READ-FULL` |
| 121 | `supabase/migrations/0014_customer_accounts.sql` | 108 | Orphaned Addendum schema: `customer` role + signup trigger `fn_handle_new_user` phone-claim logic | `READ-FULL` |
| 122 | `supabase/migrations/0015_auth_events_audit.sql` | 224 | Orphaned Addendum schema: `auth_events` table, `rpc_log_auth_event`, brute-force alert trigger | `READ-FULL` |
| 123 | `supabase/migrations/0016_payments_rpcs.sql` | 368 | Orphaned Addendum payment capture/refund RPCs (has integer division `(amount_paise / 100)` losing paise) | `READ-FULL` |
| 124 | `supabase/migrations/0017_security_hardening_rls.sql` | 296 | Orphaned Addendum RLS hardening (`customers_own_update` lacks column guard allowing self-approval/points edit) | `READ-FULL` |
| 125 | `supabase/migrations/0018_editable_bills_updated_at.sql` | 17 | Additive `bills.updated_at` column migration compatible with active flat `full_schema_setup.sql` | `READ-FULL` |
| 126 | `supabase/seed.sql` | 90 | Seed data for orphaned normalized schema (6 tables, sample menu, catch-all rate rules, placeholder admin email) | `READ-FULL` |
| 127 | `supabase/tests/rls_and_billing.sql` | 242 | Orphaned pgTAP test script for normalized TRD billing engine and RLS isolation | `READ-FULL` |
| 128 | `tailwind.config.js` | 99 | Tailwind CSS configuration defining dark slate/emerald/gold palette & custom animations | `READ-FULL` |
| 129 | `tsconfig.json` | 23 | Strict TypeScript config scoping compiler checks strictly to `src/` (excludes `supabase/functions` & `scripts`) | `READ-FULL` |
| 130 | `vite.config.ts` | 24 | Vite React build config setting `@` path alias and `chunkSizeWarningLimit: 1000` | `READ-FULL` |
