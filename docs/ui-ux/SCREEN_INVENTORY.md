# Phase 1 — Screen Inventory, Action Trace & Design Token Extraction

> **Scope:** UI Layer Only · **Audit Branch:** `ui-ux/redesign` · **Baseline Tag:** `pre-ui-redesign` (`80fe55e`)
> **Verification Rule:** Every path, line number, LOC count, class token, and handler trace below comes directly from files read and static scans run in this session. Where a file is partially scanned beyond line 750 (`src/services/db.ts`), `READ-PARTIAL` is explicitly recorded.

---

## 1. File Manifest (`src/` + Root Config/Public/Docs)

### 1.1 Source Files (`src/` — 74 files, verified 23,962 LOC incl. `vite-env.d.ts`)

| Path | LOC | Purpose (from reading) | Status |
|---|---:|---|---|
| `src/App.tsx` | 280 | Root auth gate, provider tree, active-tab routing (`ActiveNavTab`), ErrorBoundary wrapping | `READ-FULL` |
| `src/main.tsx` | 61 | React 18 root mount (`ReactDOM.createRoot`), SW registration | `READ-FULL` |
| `src/vite-env.d.ts` | 2 | Vite client ambient type reference | `READ-FULL` |
| `src/styles/index.css` | 257 | Tailwind directives, `@layer base` font (`Inter`), `100dvh`, `16px` `<768px` input override, `.tabular-nums`, `.tcn-stagger`, custom gradients | `READ-FULL` |
| **Layout** | | | |
| `src/components/layout/MainLayout.tsx` | 210 | App shell: top scroll bar, sticky header + desktop sidebar / mobile drawer + 6-tab fixed bottom nav | `READ-FULL` |
| `src/components/layout/SidebarNav.tsx` | 311 | 13-tab navigation sidebar across Operations/Management/Settings, role filter, quick booking button, lock CTA | `READ-FULL` |
| `src/components/layout/SystemHeader.tsx` | 234 | Sticky top bar: menu toggle, TCN logo/title, desktop active table & KOT badges, sync status, queue button, refresh, clock, user pill, lock button | `READ-FULL` |
| **Shared UI Primitives** | | | |
| `src/components/ui/AdminDeleteConfirmModal.tsx` | 180 | Reusable hard/soft-delete confirmation modal requiring deletion reason + 4-digit Admin PIN | `READ-FULL` |
| `src/components/ui/Badge.tsx` | 71 | Status badge component (`emerald`, `amber`, `rose`, `blue`, `purple`, `slate`, `gold`, optional dot, `sm`/`md`) | `READ-FULL` |
| `src/components/ui/Button.tsx` | 57 | Primary CTA primitive (`primary`, `secondary`, `gold`, `danger`, `ghost`, `outline`; `sm`/`md`/`lg`; `loading` spinner) | `READ-FULL` |
| `src/components/ui/CountUpNumber.tsx` | 78 | Animated odometer numeric counter honoring `prefers-reduced-motion` | `READ-FULL` |
| `src/components/ui/CustomerAutoSuggestInput.tsx` | 345 | Searchable guest autocomplete (name/phone dropdown, auto loyalty badge, clear/unlink actions) | `READ-FULL` |
| `src/components/ui/ErrorBoundary.tsx` | 153 | Section & full-page React error boundary with retry & JSON local backup download | `READ-FULL` |
| `src/components/ui/Modal.tsx` | 137 | Centered modal dialog shell with ESC handling, Tab focus trap, body scroll lock | `READ-FULL` |
| `src/components/ui/PWAInstallPrompt.tsx` | 145 | Fixed bottom/top PWA install instructions banner for iOS Safari & Chrome/Android | `READ-FULL` |
| `src/components/ui/SearchInput.tsx` | 46 | Controlled search input with Search icon and clear (`X`) button | `READ-FULL` |
| `src/components/ui/Skeleton.tsx` | 453 | Skeleton placeholders for Floor, TableGrid, Bookings, Cafe, Kitchen, Billing, CRM, Reports | `READ-FULL` |
| **Contexts & Hooks** | | | |
| `src/context/AuthContext.tsx` | 212 | Local PIN login (`admin`/`staff`), role toggle, PIN updates & resets persisted in `localStorage` | `READ-FULL` |
| `src/context/BillingContext.tsx` | 1053 | Bill creation, sequential invoice #s, edits, discounts, splits, wallet deductions, CSV ledger helpers, audit logs | `READ-FULL` |
| `src/context/CafeContext.tsx` | 600 | Menu CRUD (via sentinel order row), cart state, standalone & table-linked orders, KOT stage workflow | `READ-FULL` |
| `src/context/CustomerContext.tsx` | 311 | Customer CRM directory, wallet balance top-up/deduction, loyalty tiers, spend aggregation | `READ-FULL` |
| `src/context/TableContext.tsx` | 669 | Tables CRUD, active/paused sessions, timer accrual, table transfer, bookings CRUD + conflict validation | `READ-FULL` |
| `src/context/ToastContext.tsx` | 161 | Toast notification provider & bottom-right stack (`z-[9999]`) | `READ-FULL` |
| `src/hooks/useCustomerLookup.ts` | 236 | Debounced phone/name search & quick-create customer helper hook | `READ-FULL` |
| `src/hooks/useEscapeKey.ts` | 18 | Global `Escape` keydown listener hook | `READ-FULL` |
| **Auth Feature** | | | |
| `src/features/auth/LoginScreen.tsx` | 233 | Terminal 4-digit PIN lock keypad (`0-9`, Clear, Backspace) + 5-attempt 30s lockout timer | `READ-FULL` |
| **Dashboard & Reports Features** | | | |
| `src/features/dashboard/DashboardOverview.tsx` | 490 | Floor Command: Today/Overall KPIs, role view-mode tabs, analytics/cloth-care toggles, live table grid | `READ-FULL` |
| `src/features/dashboard/AdminTableUsageTracker.tsx` | 810 | Daily table-hours tracker & cloth ironing log/alerts across Pool & Snooker tables | `READ-FULL` |
| `src/features/dashboard/DashboardAnalyticsCharts.tsx` | 491 | Recharts revenue trend, table utilization, café category revenue, hourly traffic charts | `READ-FULL` |
| `src/features/reports/RevenueReports.tsx` | 765 | Financial audit dashboard: Today/Week/Month/Custom/All filters, payment split, CSV/Print exports | `READ-FULL` |
| **Tables & Bookings Features** | | | |
| `src/features/tables/TableFloorPlan.tsx` | 174 | Arena filter bar (`All`/`Pool`/`Snooker`), active/free counts, responsive TableCard grid | `READ-FULL` |
| `src/features/tables/TableCard.tsx` | 453 | Live table card: badge, image hero, 1s timer, running charge, guest pill, pause/resume/shift/café/stop CTAs | `READ-FULL` |
| `src/features/tables/StartSessionDialog.tsx` | 178 | Modal to start a game (guest autocomplete, 1–4 player count pills, booking prefill, notes) | `READ-FULL` |
| `src/features/tables/TransferTableModal.tsx` | 129 | Modal to move active session + linked café orders to an available table | `READ-FULL` |
| `src/features/tables/TableCafeItemsModal.tsx` | 450 | Modal/sheet to inspect/add/remove/qty-adjust café & custom items attached to an active table | `READ-FULL` |
| `src/features/tables/BookingManager.tsx` | 817 | Advance bookings list/table, status filters, CSV/PDF export, Check-In, Cancel, Clear All, New Booking modal | `READ-FULL` |
| `src/features/tables/TableStudio.tsx` | 663 | Admin CRUD for Pool/Snooker tables (`Add`/`Edit`/`Maintenance`/`Delete`), local presets | `READ-FULL` |
| **Café & Kitchen Features** | | | |
| `src/features/cafe/CafePOS.tsx` | 283 | Split-pane Walk-in Café POS: Menu Catalog or Active Standalone Bills + OrderCart drawer/panel | `READ-FULL` |
| `src/features/cafe/MenuCatalog.tsx` | 413 | Search/category-filtered café item cards with Admin quick-add/edit/delete & 1-tap add to cart | `READ-FULL` |
| `src/features/cafe/OrderCart.tsx` | 377 | Cart destination selector (Walk-in vs Active Table), guest link, qty controls, Kot/Bill dispatch | `READ-FULL` |
| `src/features/cafe/KitchenOrdersView.tsx` | 297 | 4-column KOT board (`New`/`Preparing`/`Ready`/`Served`) with mobile stage filter pills & settle/void triggers | `READ-FULL` |
| `src/features/cafe/CafeMenuStudio.tsx` | 653 | Admin Menu Studio: quick add form, full category/availability/veg filters, mobile cards & desktop table, modal | `READ-FULL` |
| `src/features/cafe/SettleCafeBillModal.tsx` | 563 | Standalone café order settlement modal (guest link, discounts, payment modes incl. wallet, receipt) | `READ-FULL` |
| **Billing Features** | | | |
| `src/features/billing/TransactionHistory.tsx` | 440 | Invoice ledger: search, payment/status filters, Today/Overall KPIs, Manual Entry, CSV export, Edit/View/Void | `READ-FULL` |
| `src/features/billing/SettleBillModal.tsx` | 964 | End-of-game settlement modal: guest lookup, inline café add/qty/custom item, discount/tax/split/wallet, finalize | `READ-FULL` |
| `src/features/billing/EditBillModal.tsx` | 1067 | Admin full invoice editor: customer, timestamps, line items, GST %, discount, split shares, audit log note | `READ-FULL` |
| `src/features/billing/EditBillAmountModal.tsx` | 244 | Compact bill amount adjustment modal (used inside Edit/Quick adjust paths) | `READ-FULL` |
| `src/features/billing/ManualNotebookEntryModal.tsx` | 674 | Handwritten/offline notebook entry back-entry modal (`Table` / `Café` / `Combined`, durations, split modes) | `READ-FULL` |
| `src/features/billing/InvoiceReceipt.tsx` | 330 | Printable receipt preview modal invoking `printThermalReceipt` | `READ-FULL` |
| **CRM & Admin Settings Features** | | | |
| `src/features/crm/CustomerList.tsx` | 433 | Customer CRM directory: add/edit customer modal, wallet top-up modal, search, cards w/ wallet/visits/spend | `READ-FULL` |
| `src/features/crm/CustomerDetailModal.tsx` | 169 | Admin customer detail modal: lifetime invoices & wallet ledger | `READ-FULL` |
| `src/features/admin/DatabaseSettings.tsx` | 320 | Live Supabase URL/Key override form, latency connection tester, localStorage reset, schema instructions | `READ-FULL` |
| `src/features/admin/ReceiptSettings.tsx` | 505 | Thermal receipt branding, 58mm/80mm paper selector, visibility checkboxes, live HTML receipt preview | `READ-FULL` |
| `src/features/admin/SecuritySettings.tsx` | 472 | Terminal PIN inspect/reveal cards, Admin+Staff 4-digit PIN update form, Restore Defaults button | `READ-FULL` |
| **Data, Services, Types & Utils** | | | |
| `src/services/supabaseClient.ts` | 135 | Supabase REST/Realtime client initializer, localStorage URL/key override helpers, health test | `READ-FULL` |
| `src/services/db.ts` | 1537 | PostgREST mapper, BroadcastChannel cross-tab sync, offline mutation queue, Realtime pub/sub, CRUD | `READ-PARTIAL` (1–750 full; 751–1537 endpoint-indexed) |
| `src/data/initialBookings.ts` | 6 | Empty initial bookings array | `READ-FULL` |
| `src/data/initialCustomers.ts` | 36 | Default seeded walk-in/regular sample customer templates | `READ-FULL` |
| `src/data/initialMenu.ts` | 128 | Default beverage/snack café menu dataset | `READ-FULL` |
| `src/data/initialTables.ts` | 92 | Default 6 Pool/Snooker table definitions & rates | `READ-FULL` |
| `src/data/mockBills.ts` | 5 | Sanitized empty initial bills array | `READ-FULL` |
| `src/types/{auth,billing,cafe,customer,receipt,table}.types.ts` | 37..122 (403 total) | Domain TypeScript interfaces across all modules | `READ-FULL` |
| `src/utils/exportBookings.ts` | 498 | CSV (UTF-8 BOM + formula-injection escape) and A4 HTML/PDF printable bookings ledger | `READ-FULL` |
| `src/utils/formatters.ts` | 159 | `formatINR`, `formatDateTime`, `formatTimeOnly`, date strings | `READ-FULL` |
| `src/utils/logger.ts` | 77 | Console/diagnostic ring-buffer logger | `READ-FULL` |
| `src/utils/printReceipt.ts` | 391 | Thermal receipt HTML template builder (`58mm`/`80mm`) + hidden iframe print dispatcher | `READ-FULL` |
| `src/utils/receiptStorage.ts` | 72 | `ReceiptConfig` `localStorage` persistence | `READ-FULL` |
| `src/utils/storage.ts` | 133 | Safe JSON `localStorage` get/set helpers & keys | `READ-FULL` |
| `src/utils/timer.ts` | 80 | Session elapsed ms/seconds, hourly prorate calculation, `HH:MM:SS` formatter | `READ-FULL` |

### 1.2 Root Config, Public Assets & Project Docs (17 files)

| Path | LOC | Purpose | Status |
|---|---:|---|---|
| `package.json` | 37 | Vite + React 18 + Lucide + Recharts + Supabase + dev Playwright/Axe scripts | `READ-FULL` |
| `.eslintrc.cjs` | 70 | Legacy ESLint v8 config (global ESLint v10 fails without `eslint.config.*`) | `READ-FULL` |
| `tailwind.config.js` | 101 | Tailwind theme extensions (`brexOrange`, `carbon`, `graphite`, `canvas`, etc.) | `READ-FULL` |
| `index.html` | 48 | Google Fonts `Inter`/`JetBrains Mono` link, PWA meta/icons, `viewport-fit=cover` | `READ-FULL` |
| `vite.config.ts` | 34 | React plugin, build chunks (`lucide-react`, `recharts`) | `READ-FULL` |
| `tsconfig.json` | 24 | Strict TS ES2020 config (excludes `tests`/`scripts` from Vite app check) | `READ-FULL` |
| `components.json` | 23 | shadcn UI configuration metadata | `READ-FULL` |
| `postcss.config.js` | 7 | Tailwind + Autoprefixer plugin setup | `READ-FULL` |
| `vercel.json` | 20 | SPA rewrite & `sw.js` / static cache headers | `READ-FULL` |
| `public/manifest.webmanifest` | 60 | PWA manifest (`#F3F3F7` background, `#FF5900` theme) | `READ-FULL` |
| `public/sw.js` | 112 | Offline shell precache (`v2.5.0`) + network-first navigation | `READ-FULL` |
| `public/favicon.svg` | 8 | SVG square TCN icon (`#0D0F14` + `#FF5900`) | `READ-FULL` |
| `README.md` | 82 | Unsynchronized project overview referencing Apple HIG | `READ-FULL` |
| `TCN_PRD.md` | 290 | Unimplemented v2 PRD (6-digit PINs, Google OAuth, `/book` public page) | `READ-FULL` |
| `TCN_DESIGN.md` | 355 | Unimplemented Zoom Blue/Navy palette (`#00053D` / `#0B5CFF`) & tokens | `READ-FULL` |
| `TCN_TRD.md` | 375 (1–100 read) | Unimplemented Supabase RPC + TanStack/Zustand/Dexie technical design | `READ-PARTIAL` |

*(Excluded per rules: `node_modules/`, `dist/`, `package-lock.json`, `docs/audit/*`, `tests/*`, PNG icon binaries.)*

---

## 2. Sitemap by Role & Navigation Topology

- **Routing Model:** Single-page state routing via `activeTab: ActiveNavTab` (`src/App.tsx`, `src/components/layout/SidebarNav.tsx:26-40`) — **no URL path changes**; `window.location.pathname` remains `/`.
- **Unauthenticated (`currentUser === null`):**
  - `LoginScreen` (`src/features/auth/LoginScreen.tsx`)
  - Global overlays: `PWAInstallPrompt` (deferred beforeinstallprompt / iOS hint), `ToastContainer`
- **Staff Role (`role: 'staff'` — 6 Operations Tabs + Global Chrome):**
  - **Bottom Nav (Mobile `<768px`, 6 slots):** `Floor` (`dashboard`) · `Tables` (`tables`) · `Book` (`bookings`) · `Café` (`cafe`) · `Kitchen` (`kitchen` w/ badge) · `More` (opens slide-over drawer)
  - **Operations Tabs Accessible:**
    1. `dashboard` (`Floor Command`) — KPIs + Live Arena grid
    2. `tables` (`Tables Arena`) — Category filter + full TableCards
    3. `bookings` (`Advance Bookings`) — Reservations ledger & Check-In
    4. `cafe` (`Café POS`) — Walk-in / Table Menu Catalog + Active Bills + Order Cart
    5. `kitchen` (`Kitchen Display (KOT)`) — 4-column KOT queue
    6. `billing` (`Billing Ledger`) — Today/Overall transactions, Receipts, Manual Notebook Entry
  - **Admin-only Role Restrictions Enforced:** Admin tabs (`reports`, `crm`, `table-studio`, `cafe-studio`, `receipt-settings`, `database`, `security`) hidden from `SidebarNav` and guarded by `isAdmin` fallback redirect in `App.tsx`; Soft-delete / Void actions open `AdminDeleteConfirmModal` requiring Admin PIN; Staff role cannot edit settled bill totals/discounts directly or clear all records.
- **Admin Role (`role: 'admin'` — All 13 Tabs):**
  - Adds **Management:** `reports` (`Revenue Reports`), `crm` (`Customer CRM`), `table-studio` (`Table Studio`), `cafe-studio` (`Menu Studio`)
  - Adds **Settings:** `receipt-settings` (`Receipt Template`), `database` (`Database Sync`), `security` (`PIN & Access`)
- **All Modals & Overlays (13):**
  1. `StartSessionDialog` (`Modal.tsx`)
  2. `TransferTableModal` (`Modal.tsx`)
  3. `TableCafeItemsModal` (custom `fixed inset-0 z-[1300]` overlay!)
  4. `SettleBillModal` (`Modal.tsx`)
  5. `EditBillModal` (`Modal.tsx`)
  6. `EditBillAmountModal` (`Modal.tsx`)
  7. `ManualNotebookEntryModal` (`Modal.tsx`)
  8. `InvoiceReceipt` (`Modal.tsx`)
  9. `SettleCafeBillModal` (`Modal.tsx`)
  10. `CustomerDetailModal` (`Modal.tsx`)
  11. `AdminDeleteConfirmModal` (`Modal.tsx`)
  12. `BookingManager` Add/Edit Booking Modal (custom `fixed inset-0 z-[1300]` overlay!)
  13. `TableStudio` Add/Edit Table Modal (custom `fixed inset-0`) + `CafeMenuStudio`/`MenuCatalog` Add/Edit Item Modals (custom `fixed inset-0`) + `CustomerList` Add/Edit & Wallet Top-Up Modals (`Modal.tsx`)

---

## 3. Screen-by-Screen Inventory & Control Trace

| Screen / Modal | Purpose & Data Shown | Controls → Handler → Context / API | States Handled vs Missing |
|---|---|---|---|
| **LoginScreen** (`auth/LoginScreen.tsx`) | Terminal unlock via 4-digit PIN | `0-9` / `Clear` / `Backspace` buttons → `handleDigit` → `login(pin)` (`AuthContext`) → verifies localStorage PINs & unlocks workspace | **Handled:** Loading, wrong-PIN error, 5-try 30s lockout (`sessionStorage`). **Missing:** Contrast on error box (`3.1:1`), keyboard numpad hint. |
| **SystemHeader + SidebarNav + MainLayout** (`components/layout/*`) | App shell, global sync/KOT status, tab switching, lock |Hamburger/More btn → opens mobile drawer; Nav items → `onSelectTab`; `New Booking` → opens bookings create; `Sync` btn → `flushOfflineQueue`/`fetchTables`; `Lock` → `logout()` | **Handled:** Offline queue count, sync status pill (`role="status"`). **Missing:** Live `Paused` tables excluded from `occupiedCount` badge; DB HTTP 500 misreports green `Synced`. |
| **Floor Command (`dashboard`)** (`DashboardOverview.tsx`) | Daily summary & live arena; Admin adds `Cloth Care` + `Analytics` | Period toggle `Today`/`Overall` → local state; View switcher (`Floor & Live Boards`, `Table Hours & Ironing`, `Analytics`, `All Views`); `Quick Booking` / `Open Table Grid` → switches tab; TableCard CTAs | **Handled:** `TableGridSkeleton`, ErrorBoundary around charts. **Missing:** No empty state when `tables.length === 0` after studio wipe; `AdminTableUsageTracker` & `Analytics` hardcode `6` tables (`tbl_p1..tbl_s3`). |
| **Tables Arena (`tables`)** (`TableFloorPlan.tsx`, `TableCard.tsx`) | Live pool/snooker floor monitoring & session ops | `All`/`Pool`/`Snooker` pills → local filter; `Start Game Session` → `StartSessionDialog` → `startSession()`; `Pause`/`Resume` → `pauseSession()`/`resumeSession()`; `Shift` → `TransferTableModal` → `transferSession()`; `Café Items` → `TableCafeItemsModal`; `Stop Timer & Preview Bill` → auto-pauses & opens `SettleBillModal`; `Trash` → `AdminDeleteConfirmModal` → `softDeleteSession()` | **Handled:** Skeleton, per-second live timer (`tabular-nums`), previous completed session summary. **Missing:** Empty filter state minimal; image hero pushes actions below mobile fold (`390x844`); long names clip `"Available"` badge (`TableCard.tsx:120`). |
| **StartSessionDialog / TransferTableModal** (`tables/*`) | Begin or migrate table game | `CustomerAutoSuggestInput` → `useCustomerLookup` (`customers`); `1..4 Players` buttons; Booking prefill dropdown; Submit → `startSession()` / `transferSession()` → `dbService.syncSession` + `syncTable` | **Handled:** Validation, available table guard. **Missing:** Centered modal on mobile without sticky footer; player pill buttons `40px` (`<44px`). |
| **TableCafeItemsModal** (`tables/TableCafeItemsModal.tsx`) | View/add/qty-adjust food/drinks linked to active table | Category pills (`All`, `Beverages`, ...); `+` / `-` / `Trash` → `updateOrderItemQty` / `placeOrder`; Custom off-menu name+price → adds synthetic item (`CafeContext.placeOrder` → `dbService.syncOrder`) | **Handled:** Bottom-aligned on `<sm` (`items-end`), empty order list. **Missing:** Qty/Remove buttons `28x28px` (`<44px`), category chips `25px` high, 10 icon buttons missing `aria-label`. |
| **Advance Bookings (`bookings`)** (`BookingManager.tsx`) | Manage advance reservations | `+ New Booking`; Search; Status chips (`All`/`Confirmed`/`Checked In`/`Cancelled`); `Export CSV` / `Print PDF` (`exportBookings.ts`); Row `Check-In` → `checkInBooking` + `startSession`; `Cancel` → `cancelBooking`; `Clear All` (`window.confirm`) → `clearAllBookings` | **Handled:** Skeleton, conflict double-booking check, mobile cards vs desktop table. **Missing:** `Clear All` uses native `window.confirm`; `Check-In` badge & button wrap at `1440px` table; search/filter icons missing `aria-label`. |
| **Café POS (`cafe`)** (`CafePOS.tsx`, `MenuCatalog.tsx`, `OrderCart.tsx`) | Counter & table refreshment ordering | View switch (`Menu Catalog`/`Active Bills`); Category pills & search; `Add` item cards → `addToCart`; Cart destination (`Walk-In`/`Table`); Customer search; `Dispatch to Kitchen` / `Generate Bill` → `placeOrder` + optional `SettleCafeBillModal` | **Handled:** Out-of-stock disable badge, empty Active Bills CTA back to Menu Catalog. **Missing:** Active Bill `"Settle"` button `36px` tall; Admin quick-edit/delete icons missing `aria-label`; native `window.confirm`. |
| **Kitchen Display (`kitchen`)** (`KitchenOrdersView.tsx`) | Live 4-stage KOT board | Mobile stage filter tabs; Column cards (`Start Preparing` → `Mark Ready` → `Mark Served` via `updateOrderStatus`); `Settle` → `SettleCafeBillModal`; `Trash` → `AdminDeleteConfirmModal` → `softDeleteOrder` | **Handled:** `KitchenOrdersSkeleton`, 4 empty-column cards, mobile 1-column stage filter. **Missing:** `h-9` (36px) buttons & missing `aria-label` on delete icon (4 nodes). |
| **Billing Ledger (`billing`)** (`TransactionHistory.tsx`, `Settle*Modal`, `Edit*Modal`, `ManualNotebook*Modal`, `InvoiceReceipt`) | Settlement, edits, offline back-entries, ledger audit | Period toggle (`Today`/`Overall`); Search + payment/status filters; `+ Notebook Entry` → `ManualNotebookEntryModal` → `createManualBill`; `CSV`; `Clear All` (`window.confirm`); Row `View` (`InvoiceReceipt` → `printThermalReceipt`), `Edit` (`EditBillModal`), `Delete` (`AdminDeleteConfirmModal` → `softDeleteBill`); Within `SettleBillModal`: qty +/- (`36x36`), inline café add, discount (`%` / `₹`), split evenly / multi-mode / wallet check → `finalizeSettlement` (`BillingContext`) | **Handled:** Audit log per edit, sequential `INV-YYYY-XXXX`, wallet check, split parity. **Missing:** `EditBillModal` split/tax chips `36px` high; `ManualNotebookEntryModal` emojis wrap & `34px`/`22px` presets fail touch size; mobile soft keyboard (`390x480`) pushes modal CTAs below fold; `window.confirm`/`window.alert` blocking. |
| **Revenue Reports (`reports`)** (`RevenueReports.tsx`) | Admin financial analytics | Date range presets (`Today`/`7d`/`30d`/`Custom`/`All`); Search; Payment mode cards; Revenue table; `Print` / `Export CSV` → `BillingContext` filter & math | **Handled:** Empty state banner, tabular totals. **Missing:** Dense horizontal metrics/table without compact mobile stacked summary; secondary gray labels `<4.5:1`. |
| **Customer CRM (`crm`)** (`CustomerList.tsx`, `CustomerDetailModal.tsx`) | Loyalty tier & wallet management (Admin) | Search; `+ Add Customer`; `Clear All` (`window.confirm`); Card `Top Up Wallet` → `topUpWallet`; `Edit` → `updateCustomer`; `Details` → `CustomerDetailModal` (lifetime bills + wallet logs); `Delete` → `deleteCustomer` | **Handled:** Auto VIP/Premium badge tiers, empty state, modal forms. **Missing:** `grid-cols-3` metric box overflows card width at `768px` (`mainOverflow: true`); header title collapses awkwardly at tablet width; `Clear All` uses native `window.confirm`. |
| **Table Studio (`table-studio`)** (`TableStudio.tsx`) | Configure venue tables & rates (Admin) | `+ Add Table`; Maintenance toggle; `Edit` modal; `Trash` (`window.confirm`); Quick presets | **Handled:** Validation against deleting live table (`disabled`), form errors. **Missing:** **21 critical missing button names** (`Edit2`, `Trash2`, `Wrench` only via `title` or blank on mobile), custom un-sheeted `fixed inset-0` overlay, native `window.confirm`. |
| **Menu Studio (`cafe-studio`)** (`CafeMenuStudio.tsx`) | Configure café items, categories, availability (Admin) | Quick-add bar; Search & filters; Availability toggle; `Edit` modal; `Trash` & Reset (`window.confirm`) | **Handled:** Mobile card + desktop table layout. **Missing:** **24 critical missing button names**, custom un-sheeted modal overlay, `<input type="checkbox">` `16x16px` hit targets, native `window.confirm`. |
| **Settings: Receipt / DB / Security** (`admin/*`) | System configuration (Admin) | `ReceiptSettings`: Store fields, `58mm`/`80mm`, 4 toggles, Save/Reset (`confirm`); `DatabaseSettings`: Supabase URL/Key inputs, Test Connection, Save, Wipe (`confirm`); `SecuritySettings`: Reveal PIN buttons, Current/New/Confirm PIN inputs, Save, Restore Defaults (`window.confirm`) | **Handled:** Connection latency badge, PIN validation rules, live receipt preview. **Missing:** `ReceiptSettings` checkboxes `16x16px` (`<44px`), `SecuritySettings` triggers `mainOverflow: true` at `320px`, `SecuritySettings` Save btn `40px`/`44px` inconsistencies & `#303030`/`#EAEAEA` off-tokens. |

---

## 4. Extracted Design Tokens (Source Audit across `src/`)

### 4.1 Core Brex Palette (Locked) vs Off-Token Drift (`60+` unique hex literals found)

| Role | Canonical Token (`tailwind.config.js` / Core) | Exact Usage Count | Off-Token Duplicates Found in `src/` |
|---|---|---:|---|
| Primary Action Accent | `#FF5900` (`brexOrange`) | 392 | `#E64E00` (26), `#C44200` (23), `#CC4400` (12), `#B84100` (4), `#FF7A29`, `#E04E00`, `#E04F00` |
| Destructive / Alert | `#FF3D00` (`dangerRed` / `rose`) | 82 | `#CF1322` (26), `#DE350B` (6), `#FF4D4F` (6), `#FFCCC7` (13), `#FFF1F0` (21), `#820014` (1), `#A8071A` (1) |
| Canvas Background | `#F3F3F7` (`canvasSlate`) | 155 | `#F8F9FA` (23), `#EAEBF0` (5), `#EAEAEA` (5), `#F3F3F5` (4), `#FAFAFB` (2), `#F1F3F5`, `#E4E6EE` (4), `#E5E5EB` (5), `#E6E8EB` (4) |
| Elevated Card / White | `#FFFFFF` | 341 | `#FFF` (5), `#FCFCFD` (3), `#FFF4ED` (21), `#FFF8F0` (5), `#FFF3E0` (3), `#FFF8E6` (2) |
| Border / Divider | `#B9BBC6` (`chromeBorder`) | 524 | `#CED4DA`, `rgba(228, 230, 238, 0.6)` (2) |
| Ink Primary | `#15191E` (`carbon`) / `#000000` | 504 / 127 | `#111111` (6), `#222222` (4), `#303030` (6), `#30333B` (4), `#444444` (20), `#0D0F14` |
| Ink Secondary / Muted | `#60646C` (`graphite`) / `#8B8D98` | 432 / 69 | `#555555` (9), `#666666` (6), `#777777` (2), `#888888` (9), `#495057` |
| Success | `#0D9926` (tint `#D1F4D2`) | 142 / 29 | `#008A00` (6), `#00875A` (4), `#F2FAF3` (2), `#EBF7EE` (2), `#B7EBB9` (2) |
| Info / Snooker Blue | `#006EF5` (tint `#D5E8FB`) | 179 / 19 | `#EBF3FF` (2), `#42578A` (5 border on `Button`) |
| Warning / Amber | `#FFA500` | 18 | `#B25E00` (5), `#D48806` (5), `#CC8400` (1) |
| VIP / Wallet Indigo | `#3C16D5` (tint `#E6E2FF`) | 14 / 5 | — |

### 4.2 Typography, Radii, Shadows, Z-Index & Focus Drift

- **Font Families:** `'Inter'` (loaded via Google Fonts `<link>` in `index.html`) + `ui-sans-serif`; monospace stack `font-mono` used **268 times** (`tabular-nums` + `slashed-zero`).
- **Font Sizes:** **20 distinct classes** spanning `text-[9px]` (7), `text-[10px]` (66), `text-[11px]` (198), `text-xs`/`text-[12px]` (333 + 165 = 498!), `text-[13px]` (71), `text-sm`/`text-[14px]` (64 + 38), `text-[15px]` (13), `text-base`/`text-[16px]` (15 + 14), `text-lg`/`text-[18px]` (11 + 4), `text-xl`/`text-[20px]` (16 + 10), `text-[22px]` (1), `text-2xl`/`text-[24px]` (26 + 4), `text-[28px]` (3), `text-3xl` (4).
- **Border Radii:** **12 variants** in arbitrary/named mixes (`rounded-[6px]` 263, `rounded-[8px]` 260, `rounded-full` 46, `rounded-[4px]` 37, `rounded` 37, `rounded-[10px]` 29, `rounded-[12px]` 21, `rounded-[3px]` 6, `rounded-[5px]` 2, `rounded-[14px]` 1, `rounded-none` 1, `rounded-t` 1). Concentric corner rule frequently violated (e.g., `rounded-[8px]` card w/ `p-3` containing `rounded-[6px]` or `rounded-[8px]` child).
- **Shadows:** **38+ unique shadow strings** (mixing pure black `rgba(0,0,0,0.04..0.18)`, carbon `rgba(21,25,30,0.05..0.22)`, orange `rgba(255,89,0,0.12..0.45)`, and Tailwind `shadow-sm`/`md`/`lg`).
- **Z-Index Layers:** `z-10`, `z-30`, `z-50`, `z-[900]`, `z-[990]`, `z-[1000]` (`SystemHeader`), `z-[1100]` (top scroll bar), `z-[1200]` (`SidebarNav` drawer), `z-[1300]` (`Modal` + 4 custom modals), `z-[2500]` (`CustomerAutoSuggestInput`), `z-[9999]` (`ToastContainer`). Note `MainLayout` mobile bottom nav has `z-[990]` vs header `z-[1000]`.
- **Focus Indicators:** Inconsistent across inputs/buttons: `focus:border-[#006EF5]` (61) mixed with `shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)]` (31 — blue border + orange ring!), `focus:border-[#FF5900]` (46), `focus:outline-none` (111 without `:focus-visible` ring), only 1 instance of `focus-visible:ring-2`.

---

## 5. Component Reuse vs Copy-Paste Matrix

| Pattern | Canonical Component | Copy-Pasted / Divergent Instances |
|---|---|---|
| Modal Overlay | `src/components/ui/Modal.tsx` (137L, w/ focus trap & ESC) | **4 inline overlays** (`BookingManager.tsx:647`, `TableStudio.tsx:444`, `CafeMenuStudio.tsx:503`, `MenuCatalog.tsx:266`) lack shared focus-trap & padding rhythm + **1 bespoke sheet** (`TableCafeItemsModal.tsx:122`). |
| Destructive Confirmation | `AdminDeleteConfirmModal.tsx` (PIN + reason) | **13 native `window.confirm`/`alert`** calls (`TransactionHistory:160`, `BookingManager:223,248`, `CustomerList:115`, `TableStudio:171`, `CafeMenuStudio:168,176`, `MenuCatalog:121`, `SecuritySettings:170`, `DatabaseSettings:93`, `ReceiptSettings:42`, `BillingContext:397,702`, `ErrorBoundary:78`). |
| Buttons & Chips | `src/components/ui/Button.tsx` (44px/48px) | Inline `<button>` pills & icon buttons in `CafePOS:221` (`36px`), `KitchenOrdersView` (`36px`), `SettleBillModal:450..651` (`26–38px`), `EditBillModal:905..914` (`36–42px`), `ManualNotebookEntryModal` (`22–34px`), `TableCafeItemsModal:238..265` (`25–34px`), `AdminDeleteConfirmModal:170` (`40px`). |
| Search Box | `src/components/ui/SearchInput.tsx` | Inline hand-rolled `<input>` search fields in `CafeMenuStudio`, `BookingManager`, `Reports` with differing heights/borders. |
| Card Headers & KPI Tiles | Inline Tailwind `bg-[#FFFFFF] border-[#B9BBC6]` | Repeated KPI card structures across `DashboardOverview`, `RevenueReports`, `TransactionHistory`, `BookingManager`, `TableStudio`, `CafeMenuStudio`, `CustomerList` with drifting padding (`p-3`, `p-4`, `p-5`, `p-6`) & radii (`6px`, `8px`, `10px`). |

---

## 6. Critical Tasks & Current Step/Tap Counts (Derived from Code)

| # | Critical Operational Task | Current Flow (UI Steps) | Min Taps (Mobile `390px`) | Min Taps (Desktop) | Observed Friction |
|---|---|---|---:|---:|---|
| 1 | **Start a Table Session** (walk-in) | Floor/Tables scroll below fold past 16:9 image? *(Free cards fit 1–1.5/screen)* → Tap `Start Game Session` (`TableCard:411`) → Optional guest search/name → Player count (`StartSessionDialog`) → Tap `Start Session` | **3–4 taps** | **3 taps** | Player selector pills `40px` height; no quick 1-tap "Solo Walk-in" default; mobile modal is centered dialog without sticky footer. |
| 2 | **Pause / Resume Active Session** | Locate TableCard → Scroll below 16:9 photo on `390px` → Tap `Pause` / `Resume` (`TableCard:331`) | **1 tap** (+scroll) | **1 tap** | Zero scroll on desktop; on `390px`, action buttons sit below fold because header photo takes ~180px. |
| 3 | **Transfer Active Table** | TableCard → Tap `Shift` (`TableCard:354`) → Select target available table (`TransferTableModal`) → Confirm | **3 taps** | **3 taps** | Straightforward; centered dialog lacks bottom sheet treatment on phones. |
| 4 | **Add Café Items to Running Table** | TableCard → Tap `Café Items` (`TableCard:366`) → Category filter / search → Tap `+ Add` (`TableCafeItemsModal`) → Close | **4 taps** | **4 taps** | `+`/`-`/`Trash` buttons `28x28px`; category pills `25px`; 10 icon buttons missing `aria-label`. |
| 5 | **Stop Timer & Settle Bill** | TableCard → Tap `Stop Timer & Preview Bill` (`TableCard:384`) → *(Optional: edit café/discount/split)* → Select Payment Mode (`Cash`/`UPI`/`Card`/`Wallet`) → Tap `Confirm & Settle Bill` (`SettleBillModal`) | **3–6 taps** (+scroll) | **3–5 taps** | Stopping timer immediately pauses session before modal confirms (`wasRunning`); modal is dense on `390x480` w/ keyboard open — primary CTA pushed off-screen! |
| 6 | **Walk-In Café POS Order + Settle** | Nav `Café` → Tap items in `MenuCatalog` → Scroll/switch to `OrderCart` → Select Walk-In / Customer → `Generate Bill` → Select mode in `SettleCafeBillModal` → Confirm | **5–7 taps** | **4–6 taps** | On mobile (`<1024px`), `OrderCart` stacks below long catalog grid (`CafePOS:112`), forcing long scroll to dispatch/checkout! |
| 7 | **Kitchen KOT Stage Progression** | Nav `Kitchen` → Filter mobile stage → Tap `Start Preparing` / `Mark Ready` / `Mark Served` (`KitchenOrdersView`) | **2 taps** | **1 tap** | `36px` mobile action buttons (`h-9`); delete icon lacks accessible name. |
| 8 | **Create Booking & Check-In** | Nav `Book` → `+ New Booking` (`BookingManager`) → Table/Date/Time/Guest → Save; later locate row → Tap `Check-In` (`BookingManager:491`) | **6 taps** (create) / **2 taps** (check-in) | **6** / **2** | Mobile `"Book"` nav tab has `aria-label` mismatch; `Check-In` button wraps at `1440px`. |
| 9 | **Admin: Manual Notebook Entry** | Nav `More` → `Billing Ledger` → `+ Notebook Entry` → Mode (`Table`/`Café`/`Combined`) + customer + rate/time + mode → Save | **7+ taps** | **6+ taps** | Emojis wrap buttons (`34px`), duration chips `22px` tall, `390px` keyboard hides submit button. |
| 10 | **Admin: Top-Up Customer Wallet** | Nav `More` → `Customer CRM` → Locate card → Tap `Top Up` (`CustomerList`) → Preset `₹` + confirm | **5 taps** | **3–4 taps** | `grid-cols-3` metric box overflows card width at `768px`; header squeezes title into vertical strip. |

---

## 7. Documentation Drift vs Live Codebase (`NEEDS OWNER DECISION`)

1. **`TCN_DESIGN.md` vs Live Code:** Spec defines a **Zoom-inspired Blue/Navy palette (`#00053D` midnight, `#0B5CFF` primary blue, `#F2F8FF` surface)** and `Plus Jakarta Sans` + `Inter`. Live code uses **Brex Light Orange/Carbon (`#FF5900` accent, `#15191E` carbon, `#F3F3F7` canvas)** + `Inter` & `JetBrains Mono`. *Live code is treated as Locked Color truth per prompt.*
2. **`TCN_PRD.md` & `TCN_TRD.md` vs Live Code:** Docs describe React Router v6 multi-URL (`/staff/*`, `/admin/*`, `/book` public self-booking w/ Turnstile), 6-digit staff PINs + Admin Google OAuth, TanStack Query + Zustand + Dexie IndexedDB, and server-side Postgres RPCs (`rpc_*`). Live app uses client-side single-route `ActiveNavTab`, 4-digit PINs stored in `localStorage` (`8888`/`1234` defaults), React Contexts + direct PostgREST REST, and local `Date.now()` timers.
3. **`README.md` vs Live Code:** Claims Apple HIG compliance (`20px` cards, `#FF3B30`/`#34C759` Apple tints, SF Pro fonts) while code implements custom `6px/8px/12px` radii and Brex tokens.
