# Cebimdeki Kasa

[![Zero Setup](https://img.shields.io/badge/Setup-Zero%20%2F%20Open%20HTML-2ea44f)](#quick-start)
[![Storage](https://img.shields.io/badge/Storage-LocalStorage%20Only-0078D4)](#privacy--local-storage)
[![Version](https://img.shields.io/badge/Version-v2.0-blue)](#release-notes)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**A zero-setup, browser-based personal finance and budget tracker—manage expenses, credit cards, recurring bills, income, and savings locally with zero accounts or servers.**

No installation, no build step, and no cloud lock-in. Extract the folder, double-click `index.html`, and track your complete budget directly in Chrome, Edge, or Firefox with full JSON backup/restore and CSV/Google Sheets export.

> **Quick Start:** Click [**Code → Download ZIP**](https://github.com/ismimberkay/cebimdekikasa/archive/refs/heads/main.zip), extract the folder, and open `index.html` in your browser. All data stays strictly in your browser's `localStorage`.

---

## Quick Navigation

**For Users:** [Quick Start](#quick-start) · [Features](#features) · [Privacy & Local Storage](#privacy--local-storage) · [Release Notes (v2.0)](#release-notes)

**For Developers:** [Tech Stack](#tech-stack) · [Project Structure](#project-structure) · [Known Limitations](#known-limitations) · [Disclaimer & License](#disclaimer)

---

## Why This App?

* **Zero setup, zero subscriptions:** Pure vanilla HTML, CSS, and JavaScript—runs directly from a local folder with no Node.js, database, or sign-up.
* **100% local privacy:** Every expense, card limit, and portfolio entry stays in your browser (`localStorage`). Move between PCs anytime via JSON backup export/import.
* **Built for real Turkish & multi-asset budgets:** Tracks credit card statements, recurring subscriptions/cashback campaigns, and gold/FX/crypto holdings (with up to 8-decimal precision and Excel-safe UTF-8 BOM CSV exports).

---

## Quick Start

1. Download the repository ZIP (or clone via `git clone https://github.com/ismimberkay/cebimdekikasa.git`).
2. Extract the archive to a permanent folder *(do not run directly from inside a ZIP file)*.
3. Double-click `index.html` to open it in Chrome, Edge, or Firefox.

> An internet connection is used only to load UI icons, date picker, charts, and market prices (CDN assets are pinned with Subresource Integrity / SRI).

---

## Features

| Page | Capability |
| :--- | :--- |
| **Dashboard** (`index.html`) | Monthly expense summary, wallet/asset balance, and quick expense entry. |
| **Expenses** (`expenses.html`) | List, filter, edit, and delete expenses; export to CSV / Google Sheets (UTF-8 BOM + formula-injection protection). |
| **Credit Cards** (`credit.html`) | Card management, credit limits, statement view, and debt payments. |
| **Recurring** (`recurring.html`) | Subscriptions, bills, automatic payments, cashback campaigns, and recurring income. |
| **Savings** (`savings.html`) | Gold, FX, and crypto holdings with up to 8-decimal fractional precision and portfolio valuation. |
| **Analysis** (`analysis.html`) | Category breakdowns and monthly spending charts. |
| **Calendar** (`calendar.html`) | Daily spending overview, upcoming bills, and public holidays. |
| **Settings** (`settings.html`) | Theme toggle, privacy mode, and schema-validated JSON backup export/restore. |
| **Guide & Feedback** (`guide.html`, `feedback.html`) | Built-in usage guide and bug report / suggestion helper. |

---

## Privacy & Local Storage

* **100% client-side:** No personal financial data is sent to any server.
* **Desktop-first layout:** Designed for wide screens (minimum `1366×768` recommended; small/mobile screens are not supported).
* **Backups:** Clearing browser site data/cookies erases `localStorage`. Export regularly via **Settings → Download Backup**, and restore on any PC via **Settings → Upload Backup**.

---

## Release Notes

<details open>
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

* Vanilla HTML, CSS, and JavaScript (zero build step)
* [Chart.js](https://www.chartjs.org/) 4.x · [Flatpickr](https://flatpickr.js.org/) 4.6.13 · [Font Awesome](https://fontawesome.com/) 6.4.0
* Browser `localStorage`

---

## Project Structure

<details>
<summary><strong>View File Layout</strong></summary>

```text
cebimdekikasa/
├── index.html        # Dashboard
├── expenses.html     # Expenses
├── credit.html       # Credit cards
├── recurring.html    # Recurring bills & income
├── savings.html      # Savings & assets
├── analysis.html     # Charts & analytics
├── calendar.html     # Calendar view
├── settings.html     # Settings & backup
├── guide.html        # Usage guide
├── feedback.html     # Feedback page
├── main.js           # Application logic
├── design.css        # Stylesheet
├── data.json         # Default empty data template
├── LICENSE
└── README.md
```

</details>

---

## Known Limitations

* Automatic payments skipped due to insufficient credit limit are not retried automatically in the same month if the limit is later increased.
* Deleting a credit card does not automatically clean up older wallet adjustment records referencing it.
* Desktop layout only (`1366×768+`). Report bugs via the GitHub [Issues](https://github.com/ismimberkay/cebimdekikasa/issues) tab.

## Disclaimer

This project was built with AI-assisted ("vibe coding") workflows for personal use. While reviewed and hardened against common bugs and XSS issues, it is provided as-is—do not rely on it as your sole financial record.

## License

MIT — see [LICENSE](LICENSE).
