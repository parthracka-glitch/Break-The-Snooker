---
name: TCN – The Cue Nation
based_on: Brex Light Fintech Design System (LOCKED Production Palette + WCAG 2.2 AA Contrast)
colors:
  primary: "#FF5900"
  primary-cta: "#C44200"
  surface: "#FFFFFF"
  background: "#F3F3F7"
  text-primary: "#15191E"
  text-secondary: "#60646C"
  border: "#B9BBC6"
  success: "#096B1A"
  info: "#0052CC"
  danger: "#CF1322"
  warning: "#875200"
typography:
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 400
  mono:
    fontFamily: "JetBrains Mono"
    fontVariantNumeric: tabular-nums
rounded:
  md: 8px
---

# TCN Design System and UI Layouts

Companion to `TCN_PRD.md` and `TCN_TRD.md`, synchronized with the live production **Brex Light Fintech** UI on branch `ui-ux/redesign`. *(Note: supersedes the pre-implementation Zoom `#0B5CFF` draft while retaining its mobile-first responsive, 44 px touch target, and WCAG 2.2 AA rules.)*

---

## 1. Principles

1. **Phone-first & one-handed.** Design at `320px–390px`, scale cleanly up to desktop. Sticky bottom actions stay within thumb reach.
2. **One primary action per view/sheet.** CTA Orange (`#C44200` on white-ink buttons for `5.09:1` AA contrast; `#FF5900` brand square/icons/borders) marks the primary action.
3. **State at a glance.** Table status is readable under 2 seconds via status dot + label + icon, never color alone.
4. **Touch targets ≥ 44 px & ≥ 8 px gap.** Every tap target enforces `min-h-[44px] min-w-[44px]` and `gap-2` (`8px`) spacing.
5. **Tabular stability.** All live timers, INR (`₹`) currency totals, and table columns use `font-mono tabular-nums` so numbers never jitter.
6. **Confirm destructive actions.** All resets, clears, and permanent deletions route through `ConfirmDialog` (never browser-native `window.confirm`).

---

## 2. Locked Design Tokens (`tailwind.config.js` & `src/styles/index.css`)

### 2.1 Color Palette & WCAG 2.2 AA Contrast Pairings

| Token | Hex | Contrast Pairing | Role |
|---|---|---|---|
| `--tcn-accent` | `#FF5900` | Accent border/icons/brand | Brand badge (`TCN`), focus halo `rgba(255,89,0,0.18)`, active border, chart accent |
| `--tcn-cta` | `#C44200` | `5.09:1` w/ `#FFFFFF` | Primary filled CTA buttons, active orange nav text, active price figures |
| `--tcn-cta-hover` | `#B84100` | `5.53:1` w/ `#FFFFFF` | Hover step of primary CTA |
| `--tcn-cta-active` | `#9E3400` | `7.13:1` w/ `#FFFFFF` | Active/pressed step of primary CTA |
| `--tcn-bg` | `#F3F3F7` | Light slate surface | App viewport background, subtle card wells |
| `--tcn-surface` | `#FFFFFF` | Solid paper | Primary cards, bottom nav, sidebars, bottom sheets, modals |
| `--tcn-ink-strong` | `#000000` | `21:1` on `#FFFFFF` | Headings, invoice totals, table names |
| `--tcn-ink` | `#15191E` | `17.5:1` on `#FFFFFF` | Body copy, input text, dark primary labels |
| `--tcn-ink-muted` | `#60646C` | `5.94:1` on `#FFFFFF` / `5.36:1` on `#F3F3F7` | Labels, subtitles, timestamps (minimum accessible muted gray) |
| `--tcn-border` | `#B9BBC6` | Structural hairline | Card/input/divider borders |
| `--tcn-success` | `#096B1A` | `5.62:1` on `#D1F4D2` | Available status, discounts, UPI receipts (`#0D9926` kept for icons/dots) |
| `--tcn-info` | `#0052CC` | `5.45:1` on `#D5E8FB` | Snooker/Booking tags, links, Card payment (`#006EF5` kept for dots/charts) |
| `--tcn-warning` | `#875200` | `6.12:1` on `#FFF8E6` | Paused/Moderate wear status (`#FFA500` kept for dots/tracks) |
| `--tcn-danger` | `#CF1322` | `5.07:1` on `#FFF1F0` / `5.57:1` on `#FFFFFF` | Errors, Delete actions, Voided receipts, Heavy wear |

### 2.2 Typography & Layout Tokens

- **Fonts:** `'Inter'` (UI sans), `'JetBrains Mono'` (timers, currency, table codes).
- **Floor Sizes:** Minimum `12px` across all interactive UI labels & captions; `.tcn-input` enforces `16px` on mobile (`<768px`) to prevent iOS Safari zoom and `14px` on desktop (`>=768px`).
- **Radii:** Concentric hierarchy — `16px` mobile bottom sheet top corners, `12px` desktop modal/KPI cards, `8px` standard cards/buttons/inputs, `6px` nested wells/chips, `full` pills/dots.
- **Z-Index Layers:** Header `z-[30]`, Mobile floating bars `z-30`, Mobile Bottom Nav `z-[35]`, Sidebar Drawer `z-[40]`, Modal Backdrop & Dialog `z-[50]`, Autosuggest Dropdowns `z-[60]`, Toasts `z-[70]`.
- **Motion:** `150–250ms` cubic-bezier transitions with complete `@media (prefers-reduced-motion: reduce)` fallbacks.

---

## 3. Navigation & Responsive App Shell (`MainLayout`, `SidebarNav`, `SystemHeader`)

- **Mobile (`< 768px`):** Sticky `SystemHeader` (compact at `320px`) + opaque white `5`-tab bottom nav (`Floor`, `Tables`, `Café`, `Kitchen`, `More`) with `env(safe-area-inset-bottom)` clearance; `Bookings`, `Billing`, `Reports`, `CRM`, and Admin tools live inside the slide-over `More` drawer and Floor Command header CTAs.
- **Tablet (`768px – 1023px`):** `72px` compact icon rail sidebar (`md:sr-only lg:not-sr-only` accessible labels + native `title` tooltips) preserving full workspace width for grids/cards.
- **Desktop (`>= 1024px`):** Fixed `240px` left navigation sidebar + fluid main workspace (`max-w-[1600px]`).
- **Dialogs & Sheets (`Modal.tsx` & `ConfirmDialog.tsx`):** Bottom sheet on `<640px` (`max-h-[92dvh]`, drag handle) and centered modal on `>=640px`, both featuring Focus Trap, Escape dismissal, and sticky `footer` action bars that remain visible above mobile virtual keyboards (`390x480`).
