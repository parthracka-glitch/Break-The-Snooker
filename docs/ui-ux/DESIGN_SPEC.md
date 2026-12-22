# Phase 3 — UI/UX Architecture, Design Spec & Wireframes

> **Scope:** UI Layer Only · **Colors LOCKED** to codebase Brex Light Palette (no new hues, no dark mode).
> **Design Goals:** Sub-2-second live table readability, one-handed mobile thumb reachability, zero horizontal overflow `>= 320px`, full WCAG 2.2 AA accessibility, and 100% functional parity.

---

## 1. Locked Color Tokens & Approved Derived States

All arbitrary colors across `src/` consolidate into CSS custom properties (`src/styles/index.css`) and Tailwind tokens (`tailwind.config.js`). Tokens tagged `[PENDING APPROVAL]` address WCAG AA contrast failures (`UX-01`) using darker/ink steps already present in the codebase.

| Token Name | CSS Variable | Hex / Value | Usage Rule | Contrast Pair |
|---|---|---|---|---|
| **Surface Canvas** | `--tcn-bg-canvas` | `#F3F3F7` | Main workspace background (eliminates `#F8F9FA`, `#EAEAEA`, `#F3F3F5`) | Ink Primary `15.95:1` |
| **Surface Card** | `--tcn-bg-card` | `#FFFFFF` | Cards, panels, sticky chrome, modals (eliminates `#FAFAFB`, `#FCFCFD`) | Ink Primary `17.65:1` |
| **Surface Subtle** | `--tcn-bg-subtle` | `#F3F3F7` | Inner summary blocks, disabled inputs, alternating rows | Ink Secondary `5.36:1` |
| **Surface Accent Tint** | `--tcn-bg-accent-tint` | `#FFF4ED` | Active card wash, booking callout, linked café pill (replaces `#FFF8F0`, `#FFF3E0`, `#FFF8E6`) | `#C44200` ink `4.68:1` |
| **Border Subtle** | `--tcn-border-default` | `#B9BBC6` | Standard card, input, divider hairline (`1px`) | — |
| **Border Soft** | `--tcn-border-soft` | `rgba(185, 187, 198, 0.45)` | Inner card dividers, row rules (derived opacity) | — |
| **Ink Strong** | `--tcn-ink-strong` | `#000000` | Display KPI numbers, page titles, modal headers | `#FFFFFF` `21.0:1` |
| **Ink Primary** | `--tcn-ink-primary` | `#15191E` | Primary body copy, card names, inputs, outlines | `#FFFFFF` `17.65:1` |
| **Ink Secondary** | `--tcn-ink-secondary` | `#60646C` | Field labels, timestamps, metadata, inactive nav (promotes `#8B8D98`) | `#FFFFFF` `5.94:1` |
| **Ink Disabled** | `--tcn-ink-disabled` | `#8B8D98` | Disabled labels/placeholders **only** (`>=14px` bold or inactive hints) | — |
| **Brand Orange** | `--tcn-accent` | `#FF5900` | Large borders, progress bar, icon accents, active left bar, focus ring | UI Chrome `3.14:1` |
| **Brand Orange Text/CTA** | `--tcn-accent-text` | `#C44200` `[PENDING APPROVAL]` | Text labels & filled button fill w/ `#FFFFFF` ink (hover `#B84100`, active `#CC4400` — derived lightness steps from `tailwind.config.js` & `TableCard:214`) | `#FFFFFF` `5.09:1` AA |
| **Success Semantic** | `--tcn-success` / `-text` | `#0D9926` / `#0B8220` `[PENDING]` | `#0D9926` dot/border · `#0B8220` small text on `#D1F4D2` | `4.97:1` white / tint |
| **Info / Snooker** | `--tcn-info` / `-tint` | `#006EF5` / `#D5E8FB` | Snooker markers, links, confirmed bookings (`#0057C2` derived step on tint if needed) | `4.62:1` on white |
| **Warning Semantic** | `--tcn-warning` / `-text` | `#FFA500` / `#9A6700` `[PENDING]` | Paused table indicator & moderate cloth wear (`#FFF8E6` bg) | `4.87:1` on white |
| **Danger Semantic** | `--tcn-danger` / `-text` | `#FF3D00` / `#CF1322` `[PENDING]` | `#FF3D00` outline/dot · `#CF1322` error copy & Danger CTA on `#FFF1F0` | `#CF1322` `5.57:1` |
| **Loyalty / VIP** | `--tcn-vip` / `-tint` | `#3C16D5` / `#E6E2FF` | Wallet / VIP loyalty badge | `9.26:1` AAA |

**Derived Interaction States (Opacity / Lightness Steps Only):**
- Subtle Surface Hover: `rgba(21, 25, 30, 0.05)` (`@media (hover: hover)` only — `UX-31`).
- Subtle Surface Active/Pressed: `rgba(21, 25, 30, 0.12)`.
- Focus Ring (Unified): `0 0 0 3px rgba(255, 89, 0, 0.25)` + `border-color: #FF5900` (`:focus-visible` everywhere).
- Modal Backdrop: `rgba(21, 25, 30, 0.60)` + `backdrop-blur-sm`.

---

## 2. Foundations: Spacing, Typography, Radii, Elevation, Icons, Motion & Z-Index

### 2.1 Spacing Scale (Strict 4 / 8 px Grid)
`4px` (`1`) · `8px` (`2`, min gap between ANY touch buttons) · `12px` (`3`, compact card internals) · `16px` (`4`, mobile page gutter & card padding) · `24px` (`6`, tablet/desktop section gap & desktop card padding) · `32px` (`8`, desktop outer padding).

### 2.2 Typography Scale (Minimum Readability Floor = `12px`)
- **Fonts:** `'Inter', ui-sans-serif, system-ui, sans-serif` (prose & controls) · `'JetBrains Mono', ui-monospace, monospace` (metrics, timers, currency, invoices).
- **Numeric Discipline:** `.tabular-nums.slashed-zero` mandatory on EVERY clock, running timer, rupee amount, split share, count pill, and phone number. Zero layout shift per second tick.
- **Line Width:** Form helper prose & empty states capped at `max-w-[65ch]`. Headings use `text-wrap: balance`; descriptions use `text-wrap: pretty`.

| Token Role | Mobile (`<768px`) | Desktop (`>=768px`) | Weight | Tracking / Leading |
|---|---|---|---|---|
| `tcn-kpi-hero` | `24px` | `28px` | `600` (`font-mono tabular-nums`) | `-0.02em` / `1.15` |
| `tcn-page-title` | `18px` (`text-lg`) | `22px` | `600` (`text-wrap: balance`) | `-0.02em` / `1.25` |
| `tcn-section-title` | `15px` | `16px` | `600` | `-0.01em` / `1.3` |
| `tcn-card-title` | `14px` | `15px` | `600` | `-0.01em` / `1.35` |
| `tcn-body` | `14px` | `14px` | `400–500` | `0` / `1.45` |
| `tcn-input` | `16px` *(prevents iOS zoom without `!important`)* | `14px` | `400` | `0` / `1.4` |
| `tcn-label` | `12px` | `12px` | `500–600` | `+0.01em` / `1.3` |
| `tcn-badge` | `12px` *(never `<11px`; removes all `9px`/`10px`)* | `12px` | `600` | `+0.02em` / `1.2` |

### 2.3 Radii & Concentric Corner Rule (`r_inner = max(4px, r_outer - padding)`)
- **Shell Cards / Modals (`12px` + `16px` mobile sheet top):** Container `12px` (`rounded-[12px]`) with `16px` padding → inner metric wells use `6px` or `4px`, NEVER `8px`/`10px` touching corners!
- **Inputs & Standard Buttons:** `8px` (`rounded-[8px]`).
- **Compact Chips / Small Action Buttons / Nested Boxes:** `6px` (`rounded-[6px]`).
- **Pills & Status Dots:** `rounded-full`.

### 2.4 Tinted Elevation (3 Levels Only)
1. `shadow-tcn-sm` (`0 1px 3px rgba(21, 25, 30, 0.06)`): Standard white cards & table wrappers.
2. `shadow-tcn-accent` (`0 4px 12px rgba(255, 89, 0, 0.16)`): Active table cards, primary hovered CTA, active POS floating cart bar.
3. `shadow-tcn-overlay` (`0 16px 36px rgba(21, 25, 30, 0.22)`): Bottom sheets, modals, floating autocomplete dropdowns, toasts.

### 2.5 Icons, Motion & Z-Index
- **Icons (`lucide-react`):** `14px` (`w-3.5 h-3.5`) in badges/chips · `16px` (`w-4 h-4`) in buttons & inputs · `20px` (`w-5 h-5`) in bottom nav & drawer. Decorative icons always have `aria-hidden="true"`; icon-only buttons **must** pass explicit `aria-label`.
- **Motion:** `180ms cubic-bezier(0.22, 1, 0.36, 1)` transform/opacity transitions only (`prefers-reduced-motion: reduce` disables all animations/transitions & odometer count-up).
- **Unified Z-Index Scale:** `z-20` sticky table/toolbar headers · `z-30` `SystemHeader` · `z-35` Mobile Bottom Nav · `z-40` Sidebar/More Drawer · `z-50` `Modal`/Sheet backdrop · `z-60` Popovers/AutoSuggest · `z-70` Toasts.

---

## 3. Responsive Grid, Breakpoints & Navigation Model

| Viewport Tier | Width | Layout Columns & Container | Margins / Gap | Navigation Pattern |
|---|---|---|---|---|
| **Mobile** | `320px–767px` | `4-col` fluid (`w-full`, `min-w-0`), `100dvh` shell | `16px` (`p-4`), `12px` gap | Fixed opaque `#FFFFFF` **5-tab bottom bar**: `Floor` · `Tables` · `Café` · `Kitchen` · `More` + `safe-area-inset-bottom`. Bookings, Billing & Admin live inside `More` drawer + 1-tap Floor Header `"Book"` action. |
| **Tablet** | `768px–1023px` | `8-col` (`md:grid-cols-2` max 2 cards/row) | `24px` (`p-6`), `16px` gap | Compact **72px Left Icon Rail** (`hover/click` expand drawer) so tablet viewport gains +168px horizontal room (cures CRM `768px` overflow!). |
| **Desktop** | `1024px–1920px+` | `12-col`, `max-w-[1440px] mx-auto` | `24–32px`, `24px` gap | Persistent **240px Left Sidebar** grouped into `Operations` / `Management` / `Settings`, plus Quick `New Booking` CTA. |

---

## 4. Shared Component Specifications

| Component | Variants & Sizes | States & Responsive Behavior | Accessibility & Touch Notes |
|---|---|---|---|
| **Button** | `primary`, `secondary`, `danger`, `ghost`, `outline`, `tonal` · `sm`/`md`/`lg` (`44/44/48px` min-h) | `whitespace-nowrap`, spinner overlay during async submit (auto-disabled to prevent double-submit). Full-width stack on `<640px` when paired in modal footer. | `focus-visible:ring-[3px]`, explicit accessible name, `>= 8px` gap between sibling buttons. |
| **Modal / Responsive Sheet** | `sm`, `md`, `lg`, `xl` + optional `footer` & `stickyHeader` props | `<640px`: Bottom-anchored sheet (`items-end`, `rounded-t-[16px]`, `max-h-[92dvh]`, drag handle pill, body `overflow-y-auto`, **sticky footer always visible above soft keyboard**). `>=640px`: Centered dialog (`max-w-*`, `max-h-[90dvh]`). | Focus trap (`Tab`), `Esc` close, `role="dialog" aria-modal="true" aria-labelledby`, return focus on close. Replaces all 5 bespoke overlays. |
| **ConfirmDialog** | `warning` (amber), `danger` (red w/ optional `"Type CLEAR"` confirm input) | Centered/Sheet confirm replacing ALL 13 native `window.confirm`/`alert` calls. Supports optional `Admin PIN` (via `AdminDeleteConfirmModal`). | Explicit Cancel + Confirm (`>=44px`), prevents accidental 1-tap wipes. |
| **TableCard (Redesigned)** | `available`, `occupied`, `paused`, `maintenance` + optional `reserved` strip | **Mobile (`<640px`):** `64×64px` compact felt thumbnail on header left + Title + Status badge side-by-side (`min-w-0 flex-1` -> zero badge clip), prominent `24px` live timer & running `₹` total side-by-side, `Pause/Shift/Café` (`44px`), and primary `Stop Timer & Preview Bill` visible **entirely above fold without scrolling**! **Desktop (`>=640px`):** Optional compact `h-28` banner photo preserving room for full metrics & controls. | Icon+Dot+Label on every status badge (never color alone); `tabular-nums` prevents timer jitter; void `Trash2` has `44×44px` hit box + `aria-label`. |
| **Data Table / List** | Desktop HTML `<table>` (`>=768px`) / Stacked Mobile Cards (`<768px`) | Status/Action cells enforce `whitespace-nowrap`; amounts `text-right font-mono tabular-nums`; search+filters bar wraps cleanly at 320px with `>=8px` gap. | Explicit `<th>` scopes; mobile cards keep one clear primary CTA. |
| **Checkbox / Toggle Rows** | 44px labeled card row (`min-h-[44px]`) | Wraps native `sr-only` or styled `20×20px` custom box inside `>=44px` full-row `<label>` with visible focus ring. Eliminates tiny `16×16px` hit-target warnings in Receipt & Menu Settings. | `aria-checked`, keyboard Space toggle, crisp `#C44200` checked fill. |
| **Toast Stack** | `success`, `error`, `info`, `warning` | Anchored `bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 md:bottom-4` so toasts NEVER cover mobile bottom nav. Dismiss `X` `44×44px`. | `role="status" aria-live="polite"`. |

---

## 5. ASCII Wireframes — Every Screen & Critical Modal (Mobile `390/320px` & Desktop `1440px`)

### 5.1 Login Screen (`LoginScreen.tsx`)
```text
MOBILE (320-390px)                        DESKTOP (1440px)
+-----------------------------------+     +-------------------------------------------------------+
|          [ TCN Logo 48x48 ]       |     |   [Subtle Canvas #F3F3F7]                             |
|       The Cue Nation Terminal     |     |         +-----------------------------------+         |
|       Enter 4-Digit Staff PIN     |     |         |          [ TCN Logo 48x48 ]       |         |
|                                   |     |         |       The Cue Nation Terminal     |         |
|       [ * ] [ * ] [ * ] [ _ ]     |     |         |      [ * ]  [ * ]  [ * ]  [ _ ]   |         |
|   [!] High-Contrast Error (#CF1322)|    |         |  [!] Error / Lockout Countdown    |         |
|                                   |     |         |   [ 1 ]    [ 2 ]    [ 3 ]         |         |
|     [ 1 ]    [ 2 ]    [ 3 ]       |     |         |   [ 4 ]    [ 5 ]    [ 6 ]         |         |
|     [ 4 ]    [ 5 ]    [ 6 ]       |     |         |   [ 7 ]    [ 8 ]    [ 9 ]         |         |
|     [ 7 ]    [ 8 ]    [ 9 ]       |     |         |  [Clear]   [ 0 ]   [Back]         |         |
|    [Clear]   [ 0 ]   [Back]       |     |         +-----------------------------------+         |
+-----------------------------------+     |         Hint: Tap digits or type on keyboard          |
Why: #CF1322 replaces low-contrast #FF3D00 error tint; 48px+ keys with 8px gap.
```

### 5.2 App Shell + Floor Command (`DashboardOverview.tsx`)
```text
MOBILE (390px)                            DESKTOP (1440px)
+-----------------------------------+     +---------------+---------------------------------------+
| [=] [TCN] The Cue.. [Synced] [O]  |     | [TCN] Arena   | [2/7 Active] [3 KOTs]   [Sync][Clk][U]|
+-----------------------------------+     |---------------|---------------------------------------|
| Floor Command           [+ Book]  |     | OPERATIONS    | Floor Command        [+ New Booking]  |
| [Today] [Overall]  (8px gap)      |     | > Floor       | [Floor & Boards][Hours][Analytics][All]|
| [3/7 Playing]  [₹14,250 Revenue]  |     |   Tables      |---------------------------------------|
| [Pool 2/4]     [Snooker 1/3]      |     |   Bookings    | [3/7 Active] [₹14,250] [3 KOTs] [Pool/Sn]
|-----------------------------------|     |   Café POS    |---------------------------------------|
| Live Tables Grid                  |     |   Kitchen [3] | Live Arena Cards (4 columns)          |
| +-------------------------------+ |     |   Billing     | +-----------+ +-----------+ +-------+ |
| | [64] Pool Table 1  [In Play]  | |     | MANAGEMENT    | | Pool 1    | | Pool 2    | | Snk 1 | |
| |      ₹240/hr       [Trash 44] | |     |   Reports     | | 00:42:18  | | Available | |Paused | |
| | 00:42:18     Tab: ₹320        | |     |   CRM         | | ₹320      | | Ready     | | ₹480  | |
| | Guest: Vikramaditya · 9822..  | |     |   Tables Edit | | [Pause][->] | |           | |[Play] | |
| | [Pause]  [Shift]              | |     |   Menu Edit   | | [Café (1)]| | [Start]   | |[Settle]
| | [Utensil Café Items (1)]      | |     | SETTINGS      | | [Stop&Bill] |             |         |
| | [Stop Timer & Preview Bill]   | |     |   Receipt/DB  +---------------+-----------------------+
| +-------------------------------+ |     Why (Tablet/Desktop/Mobile):
| [Floor][Tables][Café][KOT][More]  |     1) Tablet (768-1023px) collapses Sidebar to 72px Rail.
+-----------------------------------+     2) Bottom nav opaque 5-tab bar removes "Book" mismatch.
```

### 5.3 Tables Arena (`TableFloorPlan.tsx` & `TableCard.tsx`)
```text
MOBILE (390px) — 1 ENTIRE TABLE CARD ABOVE FOLD!
+-----------------------------------+
| Tables Arena       3 Playing · 4 Free
| [All (7)] [Pool (4)] [Snooker (3)]|  (8px gap, 44px height)
|-----------------------------------|
| +-------------------------------+ |
| | [Img] Championship Snooker 1  | |  <-- min-w-0 flex-1 prevents "Availab" clip!
| | 64x64 Full Size · ₹450/hr     | |
| | [● Available]                 | |
| |---------------------------------|
| | Ready · Green Cloth           | |
| | Prev: Rahul · 17:10 - 18:15   | |
| | [ ▶  Start Game Session ]     | |  <-- Fits cleanly with next card peeking!
| +-------------------------------+ |

DESKTOP (1440px):
- Compact `h-24` table cloth strip (not tall 16:9 block) + crisp 4-column card grid (3-col at 1024px, 2-col at 768px) with matched action baseline height.
```

### 5.4 Advance Bookings (`BookingManager.tsx`)
```text
MOBILE (390px)                            DESKTOP (1440px)
+-----------------------------------+     +-------------------------------------------------------+
| Advance Bookings    [+ New Booking]|    | Advance Bookings   [CSV] [PDF] [+ New Booking]        |
| [Search bookings...             ] |     | [All (4)] [Confirmed (2)] [Checked In (1)] [Cancelled]|
| [All(4)] [Confirmed(2)] [CheckedIn]|    | [Search name, phone, table...                       ] |
| [Export CSV] [Print PDF]          |     |-------------------------------------------------------|
| +-------------------------------+ |     | Guest & Phone | Table | Date/Time | Adv | Status | Acts|
| | Rohan Sharma     [Confirmed]  | |     | Rohan 9822..  | S1    | 20:00 60m |₹200 |[Confirmed]|[> Check-In][X]
| | 9822000123 · Snooker Table 1  | |     | Priya 9811..  | P2    | 18:30 90m |  —  |[Checked In]| — |
| | Today 20:00 · 60m · ₹200 Adv  | |     |-------------------------------------------------------|
| | [ ▶ Check-In ]   [ Cancel ]   | |     | Danger Zone (Bottom Subtle Card): [Clear All...] -> Typed Modal
| +-------------------------------+ |     Why: whitespace-nowrap on Status badge & Check-In btn stops wrapping!
```

### 5.5 Café POS (`CafePOS.tsx`, `MenuCatalog.tsx`, `OrderCart.tsx`)
```text
MOBILE (390px)                            DESKTOP (1440px)
+-----------------------------------+     +------------------------------+------------------------+
| Café POS   [Catalog] [Active Bills]|    | Café POS  [Catalog][Active]  | ORDER CART             |
| [Search drinks/snacks...        ] |     | [All] [Beverages] [Snacks]   | To: [Walk-in] [Table]  |
| [All] [Beverages] [Snacks] [Coffee]|    | +------------+ +-----------+ | Customer: [AutoSuggest]|
| +-------------------------------+ |     | | Cold Coffee| | MasalaChai| | 2x Cold Coffee   ₹180  |
| | Cold Coffee     Veg  ₹90      | |     | | ₹90   [Add]| | ₹50  [Add]| |    [-]  [2]  [+] [Del] |
| | [44px Edit][44px Del] [+ Add] | |     | +------------+ +-----------+ | Subtotal:        ₹180  |
| +-------------------------------+ |     |                              | [Send to Kitchen KOT]  |
| +-------------------------------+ |     |                              | [Direct Bill & Settle] |
| | Masala Chai     Veg  ₹50 [+Add]| |    +------------------------------+------------------------+
|===================================|
| [Cart: 2 items · ₹180] [Open -> ] | <-- Sticky bottom bar opens OrderCart as Bottom Sheet (<1024px)!
+-----------------------------------+     Why: No long scroll down past menu catalog to checkout!
```

### 5.6 Kitchen KOT Display (`KitchenOrdersView.tsx`)
```text
MOBILE (390px)                            DESKTOP (1440px)
+-----------------------------------+     +-------------------------------------------------------+
| Kitchen Display (KOT)             |     | Kitchen Display (KOT)                 5 Active Orders |
| [All (5)] [New (1)] [Prep (1)]    |     | +------------+ +-----------+ +-----------+ +----------+
| [Ready (1)] [Served (1)]          |     | | NEW (1)    | | PREPARING | | READY (1) | | SERVED   |
| +-------------------------------+ |     | | #KOT-1041  | | #KOT-1040 | | #KOT-1039 | | #KOT-1038|
| | #KOT-1041 · Pool 1 [Trash 44] | |     | | 2x Coffee  | | 1x Nachos | | 2x Chai   | | Walk-In  |
| | Vikramaditya · 4m ago         | |     | | [Start]    | | [Ready]   | | [Served]  | | [Settle] |
| | 2x Cold Coffee · 1x Sandwich  | |     | +------------+ +-----------+ +-----------+ +----------+
| | [  Start Preparing (44px h) ] | |     Why: 44px action buttons + aria-label on all delete btns.
+-----------------------------------+
```

### 5.7 Billing Ledger & Modals (`TransactionHistory.tsx`, `SettleBillModal.tsx`, `ManualNotebookEntryModal.tsx`)
```text
SETTLE BILL BOTTOM SHEET ON MOBILE WITH KEYBOARD OPEN (390x480px):
+-----------------------------------+
|        [ ---- drag handle ---- ]  |
| Settle Bill · Pool Table 1   [ X ]|  <-- Sticky Header (does not scroll away)
|-----------------------------------|
| ⏱ Paused for checkout (Cancel resumes)
| Guest: [Vikramaditya...         ] |  <-- Scrollable Body above footer
| Table (45m): ₹135  | Café: ₹180   |
| [- 44px] 2 [+ 44px] Cold Coffee   |
| Discount ₹ [ 0 ]   | Reason [   ] |
| Payment: [Cash] [UPI] [Card] [Wal]|
|===================================|  <-- PINNED STICKY FOOTER (Always visible @ 480px!)
| TOTAL DUE: ₹315   [Edit] [Confirm & Settle]
+-----------------------------------+

MANUAL NOTEBOOK ENTRY (Fixes emojis & small pills):
- Replace `🎱 Table Session` wrapping text -> crisp horizontal icon + 1-line label (`Table`, `Café`, `Combined`), min-h-[44px].
- Duration chips `30m / 45m / 1h / 1.5h / 2h`: min-h-[44px] min-w-[44px] grid/wrap with 8px gap.
```

### 5.8 Revenue Reports (`RevenueReports.tsx`)
```text
MOBILE (390px)                            DESKTOP (1440px)
+-----------------------------------+     +-------------------------------------------------------+
| Revenue Reports     [CSV] [Print] |     | Revenue Reports                [Export CSV] [Print PDF]|
| [Today][7 Days][30 Days][All][Cust]     | [Today][7d][30d][Custom][All]   [Search invoices...]  |
| [Gross Revenue Hero: ₹1,84,500]   |     | [Gross ₹1,84,500] [Collected ₹1,80k] [Avg ₹640] [Void]
| [Table Rev] | [Café Rev] | [Void] |     | [Cash/UPI/Card/Wallet Breakdown Cards (4 columns)]    |
| Stacked Transaction Cards (<768px)|     | Detailed Financial Ledger Table (>=768px)             |
+-----------------------------------+     +-------------------------------------------------------+
```

### 5.9 Customer CRM (`CustomerList.tsx` & `CustomerDetailModal.tsx`)
```text
TABLET (768px) — FIXES CRM OVERFLOW!     DESKTOP (1440px) — 3-COL CLEAN
+-----------------------------------+     +-------------------------------------------------------+
| Customer Directory & Loyalty CRM  |     | Customer Directory & Loyalty CRM   [+Add] [Danger...] |
| [+ Add Customer] [Danger Actions] |     | [Search customers...]                                 |
| [Search by name or phone...     ] |     | +-----------------+ +-----------------+ +-----------+ |
| +-------------------------------+ |     | | Vikramaditya    | | Priya Sharma    | | Arjun R.  | |
| | Vikramaditya Raj... [GOLD VIP]| |     | | Wallet: ₹2,400  | | Wallet: ₹450    | | Wal: ₹0   | |
| | Wallet:  ₹2,400  | Visits: 18 | |     | | Spent:  ₹1,84,500 | Spent: ₹12,400 | | Spn: ₹3k  | |
| | Lifetime Spent:  ₹1,84,500    | |     | | [Top Up][Detail]| | [Top Up][Detail]| | [Top Up]  | |
| | [Top Up Wallet] [History] [Ed]| |     +-----------------+ +-----------------+ +-----------+ |
+-----------------------------------+     Why: Card grid uses 1-col @ 768px (or min-w-0 flex stats) + header stacks cleanly!
```

### 5.10 Admin Studios & Settings (`TableStudio`, `CafeMenuStudio`, `ReceiptSettings`, `DatabaseSettings`, `SecuritySettings`)
```text
TABLE & MENU STUDIOS:                     SECURITY SETTINGS (320px FIXED — 0 OVERFLOW!):
- Use unified `Modal.tsx` Sheet/Dialog!   +-------------------------------+
- Icon buttons add `aria-label` + 44px.   | PIN & Access Security         |
- Quick-add & filters stack cleanly       | [Admin Card]  Current: ****   |
  on 320-390px without cramping.          | [Staff Card]  Current: ****   |
                                          | [Reveal PIN] (full row wrap)  |
RECEIPT SETTINGS (44px Checkbox Rows):    | Current Admin PIN: [____]     |
- [✓] Show Start/End Time (entire row     | New Admin PIN:     [____][Eye]|
      is 44px clickable <label>!)         | Confirm Admin PIN: [____]     |
- Live Preview scales width cleanly       | [ Save Terminal PINs ]        |
  within `max-w-full overflow-x-auto`.    | [ Restore Default Passcodes ] |
                                          +-------------------------------+
```

---

## 6. Strict Touch & Interaction Engineering Rules (Verified by Playwright After Phase 5)
1. Every `<button>`, `<a>`, `<input>`, `<select>`, tab, and chip on touch viewports: **`>= 44×44 px`**, separated by **`>= 8 px` (`gap-2`)**.
2. Zero horizontal scroll (`scrollWidth <= clientWidth`) at **`320px`** and all viewports up to **`1920px`** across both `documentElement` and `<main>`.
3. Hover effects strictly gated behind `@media (hover: hover)` — touch gets subtle `active:scale-[0.98]` feedback.
4. Mobile inputs render at **`16px`** naturally via Tailwind `text-[16px] md:text-sm` (removing global CSS `!important` hack).
5. Modals render with bottom-sheet presentation `<640px`, sticky action footers above mobile keyboards, ESC/focus-trap, and **zero native `window.alert`/`window.confirm`**.
6. Live timers update only inside individual card leaf elements via `tabular-nums`, avoiding board-wide layout shift (`CLS < 0.1`).
