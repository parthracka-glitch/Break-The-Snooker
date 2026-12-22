# Phase 4 — Phased Redesign Implementation Plan

> **Branch:** `ui-ux/redesign` (from `pre-ui-redesign` @ `80fe55e`)
> **Strict Boundaries:** Zero business logic, DB schema, API contract, auth, routing URL, env, or SW changes. Every commit must pass `tsc --noEmit`, `npm run build`, and existing characterization/service tests (`tests/01..04`).
> **Status:** **AT GATE — DO NOT EDIT `src/**` UNTIL EXPLICIT OWNER `"APPROVED"`**

---

## ⚠️ NEEDS APPROVAL (Owner Decisions Required Before Phase 5)

Review and confirm your preference on these items (reply `"APPROVED"` or specify changes per number):

1. **WCAG AA Contrast Fix on Locked Brex Palette (`UX-01` — affects `94` axe-core failures):**
   - Current codebase `#FF5900` background + `#FFFFFF` text scores **`3.14:1`** (below WCAG 2.2 AA `4.5:1` for normal text). Same for `#FF3D00` (`3.55:1`), `#0D9926` (`3.75:1`), and `#8B8D98` (`2.98–3.30:1`).
   - **Proposed Locked-Hue Fix (No New Hues):**
     - **A1 (Recommended):** Keep `#FF5900` for borders, progress indicators, large accents, and focus halos; darken filled CTA button/pill backgrounds carrying `#FFFFFF` ink to **`#C44200`** (`5.09:1`, hover `#B84100` `5.53:1`, already present in `TableCard.tsx:214` & `SidebarNav.tsx`), error copy/buttons to **`#CF1322`** (`5.57:1`, already in `AdminDeleteConfirmModal.tsx`), success badge text to **`#0B8220`** (`4.97:1`), warning text to **`#9A6700`** (`4.87:1`), and tertiary text to **`#60646C`** (`5.94:1`).
     - **A2 (Alternative):** Keep `#FF5900` button fill and change white CTA ink to dark ink **`#000000`** (`6.68:1`) or **`#15191E`** (`5.62:1`).
2. **Mobile Bottom Navigation Consolidation (`UX-03` — fixes `48` axe label-mismatch errors & `6`-item squeeze):**
   - Consolidate mobile bottom bar (`<768px`) from `6` tabs (`Floor`, `Tables`, `Book`, `Café`, `Kitchen`, `More`) to **`5` tabs** (`Floor`, `Tables`, `Café`, `Kitchen`, `More` — with `Bookings` & `New Booking` prominently at top of `More` drawer and quick CTA on `Floor Command`), OR keep `6` items and fix `aria-label="Book"` to match visible label. Confirm **5 tabs (Recommended)**.
3. **Typography Stack:**
   - Keep existing **`Inter` + `JetBrains Mono`** (`index.html`)? Or switch to another stack? Recommend **keep existing `Inter` + `JetBrains Mono`** (zero new runtime dependencies).
4. **Update `TCN_DESIGN.md` Spec File:**
   - Authorize updating `TCN_DESIGN.md` (currently specifies Zoom `#0B5CFF` blue/navy) in Batch 5 so repository docs match the locked Brex `#FF5900` production UI.
5. **Small Non-UI Items Logged in `OUT_OF_SCOPE_FINDINGS.md` (Optional Opt-In):**
   - Keep **strictly UI-only** (leave `OOS-01..OOS-08` untouched), OR approve including lightweight fixes:
     - `OOS-02`: `SystemHeader.tsx:144` count `occupied || paused` in header `Active` badge (matches Dashboard KPI `3/7` instead of `2/7`).
     - `OOS-01`: `src/services/db.ts:615,646` report `'offline'`/`'error'` instead of green `'connected'` when Supabase returns HTTP 500/error (`error500__dashboard__390x844.png`).
     - `OOS-03`: Dynamic table count in `AdminTableUsageTracker.tsx` & `DashboardAnalyticsCharts.tsx` (instead of hardcoded `6` tables).

---

## Phased Execution Plan (Independently Deployable Batches)

### Batch 1 — Design Tokens & Theme Layer Refactor (Zero Functional Change)
- **Addresses:** `UX-01` (subject to Approval #1), `UX-15`, `UX-21`, `UX-22`
- **Files Touched:** `tailwind.config.js`, `src/styles/index.css`
- **Changes:**
  - Define `--tcn-*` CSS custom properties for surfaces, inks, semantic pairs, concentric radii, 3 elevation tokens, focus ring, z-index scale, and tabular numerals.
  - Eliminate raw `input { font-size: 16px !important }` global hack by replacing `<16px` mobile form classes with responsive tokens (`text-[16px] md:text-sm`).
  - Add clean `@media (prefers-reduced-motion: reduce)` & `@media (max-height: 440px)` landscape utility rules.
- **Risk:** Low (CSS variable additions preserve existing utility classes during transition).
- **Proof:** `npx tsc --noEmit`, `npm run build`, screenshot visual diff confirming zero unintended shift.
- **Rollback:** `git revert <commit-sha>` (`ui(tokens): ...`).

### Batch 2 — Layout Primitives, Navigation Shell & Modal/Confirm System
- **Addresses:** `UX-03`, `UX-06`, `UX-08`, `UX-12`, `UX-13`, `UX-14`, `UX-16`, `UX-19`
- **Files Touched:**
  - `src/components/layout/MainLayout.tsx`
  - `src/components/layout/SidebarNav.tsx`
  - `src/components/layout/SystemHeader.tsx`
  - `src/components/ui/Modal.tsx`
  - `src/components/ui/ConfirmDialog.tsx` *(new internal UI component — zero runtime deps)*
  - `src/context/ToastContext.tsx`
- **Changes:**
  - **Mobile Bottom Nav:** Opaque `#FFFFFF`, `z-35`, safe-area padding, approved 5-tab layout (`Floor`, `Tables`, `Café`, `Kitchen`, `More`), aligned `aria-label` / visible text (`0` label-content mismatches).
  - **Tablet (`768–1023px`) & Desktop (`>=1024px`):** Collapsible `72px` compact icon rail on tablet + `240px` sidebar on desktop, reclaiming horizontal room for tablet grids.
  - **SystemHeader:** Fix `"The Cue Nation"` brand truncation on `320px`/`768px` (compact `TCN` icon + `Cue Nation` / responsive type), enforce `>=8px` (`gap-2`) between header buttons.
  - **Modal.tsx:** Add mobile bottom-sheet presentation (`<640px`, `rounded-t-[16px]`, `max-h-[92dvh]`) + pinned sticky `footer` slot visible above `390×480` keyboard.
  - **ConfirmDialog:** Accessible warning/danger replacement for all 13 native `window.confirm`/`alert` popups (with optional typed confirmation `"CLEAR"` for full-table wipes).
  - **Toasts:** Move container above mobile nav (`bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-4`) with `44×44px` close button.
- **Risk:** Medium (affects global shell & all modals; test ESC, Tab trap, role filtering, mobile drawers thoroughly).
- **Proof:** Playwright capture of Staff & Admin shells (`320px–1920px`), `390×480` keyboard sheet check, `667×375` landscape check, `0` console/axe regressions.
- **Rollback:** `git revert <commit-sha>`.

### Batch 3 — Shared UI Components & Controls
- **Addresses:** `UX-01`, `UX-02`, `UX-07`, `UX-15`, `UX-21`, `UX-24`
- **Files Touched:**
  - `src/components/ui/Button.tsx`
  - `src/components/ui/Badge.tsx`
  - `src/components/ui/SearchInput.tsx`
  - `src/components/ui/CustomerAutoSuggestInput.tsx`
  - `src/components/ui/AdminDeleteConfirmModal.tsx`
  - `src/components/ui/PWAInstallPrompt.tsx`
  - `src/components/ui/Skeleton.tsx`
- **Changes:**
  - Enforce `min-h-[44px]` across all buttons/clear triggers (`AdminDeleteConfirmModal` submit `40->44px`, `CustomerAutoSuggestInput` Clear/Unlink `36->44px`, `PWAInstallPrompt` close `->44px`).
  - Unify single crisp `:focus-visible` ring across all inputs/buttons (`#FF5900` halo).
  - Anchor `CustomerAutoSuggestInput` results menu with `top-full mt-1` (`z-60`) instead of brittle `top-[66px]`.
  - Apply AA contrast foreground/background token classes to `Button` and `Badge` (`>=12px`).
- **Risk:** Low.
- **Proof:** `axe-core` contrast + target size scan across login, dialogs, and search inputs.
- **Rollback:** `git revert <commit-sha>`.

### Batch 4 — Screens by Operational Criticality (Incremental Per-Feature Commits)

#### Step 4a — Live Table Floor & Session Controls *(Highest Priority)*
- **Files:** `TableFloorPlan.tsx`, `TableCard.tsx`, `StartSessionDialog.tsx`, `TransferTableModal.tsx`, `TableCafeItemsModal.tsx`
- **Fixes (`UX-02`, `UX-05`, `UX-07`, `UX-08`, `UX-10`, `UX-14`):**
  - Redesign `TableCard` mobile layout: `64×64` compact thumbnail beside header on `<640px` so Live Timer, Running Tab, `Pause/Shift`, `Café Items`, and `Stop Timer & Preview Bill` all sit **above the fold on `390×844`**.
  - Add `min-w-0 flex-1` on `TableCard` left header so `"Championship Snooker 1"` never clips `"Available"` badge (`UX-10`).
  - Migrate `TableCafeItemsModal` onto `Modal.tsx` sheet + upgrade `28×28` stepper/remove controls & `25px` category tabs to `44×44` with contextual `aria-label`s.
  - Upgrade `StartSessionDialog` player count buttons (`40px -> 44px`) and bottom-sheet footer.
- **Commit:** `ui(tables): redesign compact mobile TableCard and 44px modal controls`

#### Step 4b — Billing, Settlement & Manual Notebook Entries
- **Files:** `TransactionHistory.tsx`, `SettleBillModal.tsx`, `EditBillModal.tsx`, `EditBillAmountModal.tsx`, `ManualNotebookEntryModal.tsx`, `InvoiceReceipt.tsx`
- **Fixes (`UX-02`, `UX-06`, `UX-07`, `UX-16`, `UX-18`, `UX-22`):**
  - Wire `Modal.tsx` `footer` sticky slot in `SettleBillModal`, `EditBillModal`, and `ManualNotebookEntryModal` so primary `Confirm` CTA stays pinned when phone soft keyboard opens (`390×480`).
  - Add `"Timer paused for checkout — cancelling resumes live clock"` microcopy banner (`UX-18`).
  - Replace emojis & `22–36px` preset/qty/tab buttons with `44px` Lucide controls (`tabular-nums`); add `aria-label`s on all trash/view/edit/qty icon buttons.
  - Replace `TransactionHistory` native `confirm()` & prominent red `Clear All` with tucked Admin Danger Action + typed `ConfirmDialog`; swap `BillingContext.tsx` / context user-facing `alert`s via toast/error state *(keep business rules unchanged — or verify `BillingContext` check if `alert` needs moving to UI/toast callback!)*.
- **Commit:** `ui(billing): add keyboard-safe sticky settlement footers and 44px controls`

#### Step 4c — Advance Bookings, Café POS & Kitchen KOT
- **Files:** `BookingManager.tsx`, `CafePOS.tsx`, `MenuCatalog.tsx`, `OrderCart.tsx`, `KitchenOrdersView.tsx`, `SettleCafeBillModal.tsx`
- **Fixes (`UX-02`, `UX-07`, `UX-08`, `UX-11`, `UX-14`, `UX-16`, `UX-17`):**
  - Migrate `BookingManager` & `MenuCatalog` overlays onto unified `Modal.tsx`; replace native `confirm()` with `ConfirmDialog`.
  - Add `whitespace-nowrap` to Bookings desktop `Check-In` button & `Checked In` badge (`UX-11`).
  - Add mobile sticky Cart Summary bar (`bottom-[calc(4.5rem+env(safe-area-inset-bottom))]`) to `CafePOS` opening `OrderCart` in a bottom sheet on `<1024px` (`UX-17`).
  - Upgrade `CafePOS` (`36px` Settle btn) & `KitchenOrdersView` (`h-9` stage CTAs) to `min-h-[44px]` + contextual `aria-label`s + `>=8px` chip spacing.
- **Commit:** `ui(cafe-bookings): add sticky mobile POS cart sheet and non-wrapping booking actions`

#### Step 4d — Dashboard, Reports & Customer CRM
- **Files:** `DashboardOverview.tsx`, `AdminTableUsageTracker.tsx`, `DashboardAnalyticsCharts.tsx`, `RevenueReports.tsx`, `CustomerList.tsx`, `CustomerDetailModal.tsx`
- **Fixes (`UX-08`, `UX-09`, `UX-16`, `UX-20`, `UX-22`, `UX-23`):**
  - Fix `CustomerList` `768×1024` `mainOverflow: true`: switch tablet grid to `1-col` or spacious `lg:grid-cols-2 xl:grid-cols-3`, stack page header cleanly, wrap inner metric cells cleanly (`min-w-0`), replace `Clear All` `confirm` with `ConfirmDialog`.
  - Add designed empty-table CTA state (`Go to Table Studio`) when `tables.length === 0` (`UX-20`).
  - Polish `RevenueReports` mobile hero stacking & responsive cards (`UX-23`).
- **Commit:** `ui(crm-reports): fix tablet CRM overflow and add empty floor state`

#### Step 4e — Admin Studios & System Settings
- **Files:** `TableStudio.tsx`, `CafeMenuStudio.tsx`, `ReceiptSettings.tsx`, `DatabaseSettings.tsx`, `SecuritySettings.tsx`
- **Fixes (`UX-02`, `UX-04`, `UX-07`, `UX-14`, `UX-16`):**
  - Fix **`SecuritySettings.tsx` `320×568` overflow (`UX-04`)** by stacking PIN cards & reveal buttons cleanly on narrow phones (`min-w-0`, `flex-wrap`).
  - Add **all 45 missing `aria-label`s** across `TableStudio` (`21`) & `CafeMenuStudio` (`24`); migrate custom overlays onto `Modal.tsx`.
  - Convert bare `16×16` `<input type="checkbox">` elements in `ReceiptSettings` & `CafeMenuStudio` into `>=44px` accessible full-row `<label>` toggle switches (eliminates touch warnings across all 9 viewports!).
  - Replace remaining `window.confirm()` calls with `ConfirmDialog`.
- **Commit:** `ui(admin): resolve 320px Security overflow and Studio/Settings accessibility gaps`

### Batch 5 — Final Token Sweep, Motion Polish & Doc Sync
- **Files:** `src/**` audit grep (`0` un-tokenized off-palette colors/focus classes), `TCN_DESIGN.md` (if Approval #4 granted), skeleton/empty/hover polish.
- **Proof (Phase 6 Gate):**
  - Re-capture **228+ AFTER screenshots** (`docs/ui-ux/screenshots/after/`) using `scripts/ui-ux-baseline.mjs`.
  - Verify `0` `axe-core` critical/serious violations (except explicitly owner-waived contrast items if Option A/B wasn't chosen), `0` `overflowCaptures`, `0` `smallTargets`, `0` `crampedPairs < 8px`, `0` `missingIconNames`, `0` console errors.
  - Measure step/tap count parity (`After <= Before`), run full `tsc --noEmit && npm run build && node --test tests/*.mjs`, run Lighthouse local audit (`Accessibility >= 95`, `CLS < 0.1`, `LCP < 2.5s`).

---

## Pre- & Post-Batch Verification Checklists (Run Per Batch)
- [ ] `npx --no-install tsc --noEmit` exits `0`
- [ ] `npm run build` exits `0`
- [ ] `node --test tests/01-characterization-utils.test.mjs tests/02-service-and-db-bugs.test.mjs tests/03-contexts-e2e-edge.test.mjs tests/04-uiux-principles-audit.test.mjs` — baseline pass rate maintained (`0` new failures)
- [ ] `0` external network requests in Playwright mock verification
- [ ] `data-testid` / `id` / role guards intact (`PARITY_CHECKLIST.md` = 100%)
- [ ] One small atomic commit per step (`ui(<area>): ...`)
