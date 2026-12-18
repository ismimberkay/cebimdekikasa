# Cebimdeki Kasa

[![PWA Ready](https://img.shields.io/badge/PWA-Offline%20Ready-2ea44f)](#quick-start)
[![Storage](https://img.shields.io/badge/Storage-IndexedDB%20Local--Only-0078D4)](#privacy--local-storage)
[![Version](https://img.shields.io/badge/Version-v3.0.1-blue)](#release-notes)
[![Tests](https://img.shields.io/badge/Tests-159%20Unit%20%2B%2016%20E2E-2ea44f)](#tech-stack)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Live Demo:** [https://ismimberkay.github.io/cebimdekikasa/](https://ismimberkay.github.io/cebimdekikasa/)

**A local-first, offline-capable (PWA) personal finance and budget tracker—manage multi-account balances, budgets, credit card statements, recurring bills, income, and savings locally with zero accounts, zero servers, and zero CDN dependencies.**

Built with Vite, React, TypeScript, Dexie (IndexedDB), and Zod. Runs smoothly on desktop and mobile (`360px–1920px`), migrates existing v1/v2 data automatically, and supports AES-256-GCM password-encrypted backups right in the browser.

> **Quick Start:** Open the [**Live Demo**](https://ismimberkay.github.io/cebimdekikasa/) directly in your browser (or install it as a PWA for offline use). You can also download [`cebimdekikasa-v3.0.1-dist.zip`](https://github.com/ismimberkay/cebimdekikasa/releases/latest) from Releases and serve it locally (`npx serve .` or `python -m http.server 8080`). All data stays strictly in your browser's local **IndexedDB**.

---

## Quick Navigation

**For Users:** [Quick Start](#quick-start) · [Features](#features) · [Keyboard Shortcuts](#keyboard-shortcuts) · [Privacy & Local Storage](#privacy--local-storage) · [Release Notes (v3.0.1)](#release-notes)

**For Developers:** [Tech Stack](#tech-stack) · [Development](#development) · [Project Structure](#project-structure) · [Disclaimer & License](#disclaimer)

---

## Why This App?

* **100% local privacy, zero CDNs:** Every transaction, budget, card statement, and portfolio trade stays in your browser's **IndexedDB**. No analytics, no sign-up, and no external CDN scripts or fonts.
* **Offline-first & mobile-ready (PWA):** Works on phones (`360px+`) and desktops (`1920px+`), installs to your home screen, and reloads offline via a Workbox Service Worker.
* **Accurate Turkish & multi-asset ledger:** Integer kuruş arithmetic, Turkish number parsing (`1.500`, `1.500,75`), derived account balances (no ledger drift), transfer-based card payments (no double-counting), 2025–2030 Turkish public/religious holidays, and weighted-average cost tracking for Gold/FX/BTC.
* **Seamless v1/v2 migration & encrypted backups:** Auto-detects legacy `localStorage` data on first launch, strips legacy CVC fields automatically, and supports plain JSON, **WebCrypto AES-256-GCM** encrypted backups (`.enc.json`), and Excel-safe CSV export/import.

---

## Quick Start

### Run Prebuilt Release (Recommended for Users)

1. Download `cebimdekikasa-v3.0.1-dist.zip` from the [Releases](https://github.com/ismimberkay/cebimdekikasa/releases) page and extract it to a permanent folder.
2. Start a local static server inside the extracted folder *(modern ES modules and PWA Service Workers require `http://localhost` or `https://`)*:
   ```bash
   npx serve .
   # or with Python:
   python -m http.server 8080
   ```
3. Open the local URL in Chrome, Edge, Firefox, or Safari. Use **Install App / Add to Home Screen** in your browser to run it offline as a PWA.

> **Upgrading from v1/v2?** Existing `localStorage` data is detected during onboarding for one-click migration (with an automatic pre-migration snapshot). You can also import older v1/v2 JSON backups anytime from **Settings → Backup**.

---

## Features

| View | Capability |
| :--- | :--- |
| **Dashboard** (`#/dashboard`) | Net worth, monthly income/expense cards, 6-month income vs. expense SVG bar chart, category donut, top budget bars, recent activity, and upcoming 14-day card/recurring dues. |
| **Transactions** (`#/transactions`) | Unified **Expense / Income / Transfer** entry with optional credit-card installments (`1–24`), input format masks, multi-field search (`/`), filters, full editing, Google Sheets TSV clipboard copy, 5-second **Undo** toast, and 30-day **Trash**. |
| **Accounts & Cards** (`#/accounts`) | Multi-account support (Cash, Bank, Credit Card, Investment), interactive 3D credit card visual (optional last 4 digits & MM/YY expiry), account archiving, single-source statement view (cutoff, holiday-aware due date, available limit), and transfer-based **Pay Debt**. Full card numbers and CVC/CVV are never requested or stored. |
| **Budgets** (`#/budgets`) | Overall monthly budget and per-category limits with color + icon + text status indicators (`≥80%` warning, `≥100%` exceeded). |
| **Recurring** (`#/recurring`) | Unified scheduler for recurring expenses and income, month-end clamping (`29–31`), cashback campaigns (fixed or %, future end dates), pause without deleting past entries, and one-click **Mark as Paid** for manual plans. |
| **Savings & Portfolio** (`#/savings`) | Gold (gram), USD, EUR, and BTC trade tracking with weighted-average cost, realized/unrealized P&L, negative-stock guard, atomic cash-leg sync, and optional cached market price refresh. |
| **Analysis** (`#/analysis`) | 6/12-month cashflow trend SVG bar chart, category breakdown donut (transfers and asset purchases excluded), and month-over-month category comparison table. |
| **Calendar** (`#/calendar`) | Mon–Sun monthly calendar with daily income/expense totals, card due dates, recurring schedules, and 2025–2030 Turkish public/religious holiday badges. |
| **Settings** (`#/settings`) | Light / Dark / System theme, independent **Privacy Mode** blur, plain or **AES-256-GCM** encrypted JSON backups, CSV export/import (UTF-8 BOM + formula-injection protection), Google Sheets TSV export, category manager, and `"SİL"`-confirmed reset. |
| **Guide & FAQ** (`#/guide`) | Always-accessible quick start, keyboard shortcuts, searchable FAQ accordion, optional 2-stage interactive Spotlight Product Tour launcher (Basics → Details → Guide), and support links. |

### Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `N` | Open the new transaction modal (when not typing in an input) |
| `/` | Jump to Transactions and focus the search bar |
| `Esc` | Close the active modal |

---

## Privacy & Local Storage

* **100% client-side:** All financial records stay in your browser's **IndexedDB** (`navigator.storage.persist()` requested).
* **Zero CDN tracking:** UI icons (`lucide-react`), charts (native SVG), and fonts are bundled locally.
* **Optional market prices:** External requests are only made to public rate APIs when you refresh prices in **Savings**; offline or unreachable symbols fall back cleanly to cached values or `"Unknown"` (never `0`).
* **Encrypted backups:** Export regularly via **Settings → Backup**. Optional password encryption uses browser-native **WebCrypto PBKDF2-SHA256 (100,000 iterations) + AES-256-GCM** with a fresh random salt and IV per export.

---

## Release Notes

<details open>
<summary><strong>v3.0.1 — December 2026 (Spotlight Product Tour, Input Format Masks, UX Parity & PWA Polish)</strong></summary>

* **Interactive Spotlight Product Tour & Guide:** Anchored 2-stage Spotlight tour (`Basics` → `Details` → `Guide & FAQ`), searchable FAQ accordion aligned with card privacy fields, and early-release feedback banner.
* **UX parity & input masks:** Project-wide Turkish money/date/card format masks, 3D flip credit card visual, inline quick-add category creation, savings history line chart + sell-all helper, and one-click Google Sheets TSV copy.
* **PWA & metadata polish:** Added raster `180×180` (`apple-touch-icon.png`), `192×192`, and `512×512` PNG icons alongside SVG/maskable icons, OpenGraph/Twitter social preview metadata, and expanded automated verification to **159 unit/component tests** and **16 Playwright Chromium E2E tests**.

</details>

<details>
<summary><strong>v3.0.0 — December 2026 (Complete Modular Rewrite, IndexedDB v3, Budgets, PWA & Encrypted Backups)</strong></summary>

* **Architecture & quality:** Rebuilt from a single-file script into a strict TypeScript + React 19 + Vite 6 SPA with pure domain modules (`ledger`, `statement`, `scheduler`, `portfolio`, `budget`), verified by automated Vitest unit/component tests (~92% line coverage; 100% domain coverage) and Playwright Chromium E2E tests (`159` unit + `16` E2E on current v3.0.x).
* **Ledger & data integrity (v3):** Migrated to Dexie IndexedDB with Zod schema validation; balances are derived directly from transactions, card debt payments are first-class `transfer` records (eliminating analysis double-counting), and all relations use stable IDs instead of display names.
* **Critical fixes carried forward:** Eliminated monthly recurring-income page crashes, duplicate `saveData` overrides, Turkish amount parsing errors (`1.500` → `1.5`), and plaintext CVC storage (removed from UI and stripped during migration).
* **New features:** Monthly overall & category budgets, multi-account ledger, unified Expense/Income/Transfer + installment modal, 5-second Undo toast + 30-day Trash, CSV import/export, 2025–2030 Turkish holiday calendar, onboarding wizard with one-click v1/v2 migration, and **WebCrypto AES-256-GCM** encrypted backups.
* **Design, accessibility & PWA:** "Calm fintech" design tokens with WCAG AA light/dark themes, independent `data-theme` / `data-privacy` attributes, keyboard-accessible modals/tabs, full responsive layout (`360px–1920px`) with mobile bottom navigation, zero external CDNs, and Workbox offline PWA support.

</details>

<details>
<summary><strong>v2.0 — December 2026 (Precision, Auto-Payments & Security Hardening)</strong></summary>

* **Monetary precision:** Fixed 100× scaling issues across asset sell-all, asset editing, fixed cashback, recurring edits, credit card quick-pay, and high-spend thresholds; preserved up to 8 decimals for fractional assets (e.g., BTC).
* **Auto-payments:** Added duplicate-month protection, prevented false "paid" notifications on insufficient credit limit, and linked cash auto-payments to wallet entries.
* **Dates:** Clamped 29th/30th/31st recurring entries in shorter months and prevented invalid dates.
* **Exports (CSV / TSV):** Fixed 100× scaling, added UTF-8 BOM for Excel compatibility, and mitigated CSV formula injection (`=`, `+`, `-`, `@`).
* **Security:** Added HTML escaping (`escapeHTML`) across user-supplied fields to prevent XSS, schema validation on backup restore, and pinned CDN dependencies with SRI.
* **Stability:** Added `localStorage` quota error handling, monotonic ID generation, and cache-version alignment across pages.

</details>

---

## Tech Stack

* **Build & PWA:** [Vite](https://vite.dev/) 6 · [`vite-plugin-pwa`](https://vite-pwa-org.netlify.app/) (Workbox precache)
* **UI:** [React](https://react.dev/) 19 · [TypeScript](https://www.typescriptlang.org/) (`strict: true`) · [Lucide](https://lucide.dev/) icons · Custom accessible SVG charts
* **Storage & Validation:** [Dexie](https://dexie.org/) 4 (IndexedDB) · [Zod](https://zod.dev/) 4
* **Crypto:** Browser-native WebCrypto API (`PBKDF2-SHA256` + `AES-256-GCM`)
* **Testing:** [Vitest](https://vitest.dev/) · Testing Library · [Playwright](https://playwright.dev/)

---

## Development

Requires **Node.js 20+**.

```bash
git clone https://github.com/ismimberkay/cebimdekikasa.git
cd cebimdekikasa
npm install
npm run dev
```

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the local Vite development server |
| `npm run typecheck` | Run strict TypeScript type-checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint across `src/` |
| `npm test` | Run all 159 unit & UI component tests (`vitest run`) |
| `npm run test:coverage` | Generate V8 code coverage report |
| `npm run build` | Build production bundle + `manifest.webmanifest` + `sw.js` into `dist/` |

---

## Project Structure

<details>
<summary><strong>View File Layout</strong></summary>

```text
cebimdekikasa/
├── .github/workflows/          # GitHub Pages CI/CD workflow
├── BENI OKU.txt                # Quick Turkish local-usage note
├── index.html                  # SPA entry point & OpenGraph/PWA meta tags
├── public/icons/               # PNG (180/192/512) + SVG & maskable PWA icons
├── src/
│   ├── core/                   # Kuruş money math, TR parser, format masks, dates/holidays, Zod schemas
│   ├── domain/                 # Pure ledger, statement, scheduler, portfolio & budget logic
│   ├── data/                   # Dexie DB, repositories, v1/v2 migration, JSON/CSV & AES-GCM backup
│   ├── services/               # Optional cached market-price fetcher
│   ├── styles/                 # Calm fintech design tokens, base, components & feature CSS
│   ├── ui/                     # Accessible UI primitives, AppShell & SVG charts
│   ├── app/                    # Hash router & IndexedDB-backed AppDataContext
│   └── features/               # Dashboard, Transactions, Accounts, Budgets, Recurring, Savings, Analysis, Calendar, Settings, Guide, Tour, Onboarding
├── tests/e2e-v3/               # Playwright Chromium end-to-end test suite (16 specs; run via external Playwright runner)
├── vite.config.ts
├── vitest.config.ts
├── LICENSE
└── README.md
```

</details>

---

## Disclaimer

This project was built with AI-assisted workflows for personal use. While backed by automated unit, E2E, and QA verification, it is provided as-is—keep regular backups and do not rely on it as your sole financial record.

## License

MIT — see [LICENSE](LICENSE).
