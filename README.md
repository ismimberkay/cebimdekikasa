# Cebimdeki Kasa

A zero-setup, browser-based personal finance and budget tracker. Track expenses, credit cards, recurring bills, income, and savings/investments from a single local dashboard.

> All data stays in your browser (`localStorage`). Nothing is sent to any server.

---

## Features

| Page | Purpose |
| --- | --- |
| **Dashboard** (`index.html`) | Monthly expense summary, wallet/asset balance, quick expense entry |
| **Expenses** (`expenses.html`) | List, filter, edit, delete expenses; export to CSV / Google Sheets |
| **Credit Cards** (`credit.html`) | Card management, credit limits, statement view, debt payments |
| **Recurring** (`recurring.html`) | Subscriptions, bills, automatic payments, cashback campaigns, recurring income |
| **Savings** (`savings.html`) | Gold, FX, and crypto holdings and portfolio valuation |
| **Analysis** (`analysis.html`) | Category and monthly charts |
| **Calendar** (`calendar.html`) | Daily spending, upcoming bills, and public holidays |
| **Settings** (`settings.html`) | Theme, privacy mode, backup export and restore |
| **Guide** (`guide.html`) | Built-in usage guide |
| **Feedback** (`feedback.html`) | Bug reports and suggestions |

---

## Quick Start

No installation or server required:

1. Click **Code → Download ZIP** (or clone the repository).
2. Extract the archive to a folder (do not run directly from inside a ZIP file).
3. Double-click `index.html` to open it in Chrome, Edge, or Firefox.

> An internet connection is used to load UI icons, date picker, charts, and market prices.

---

## Important Notes

- **Desktop-first layout:** Designed for wide screens (minimum `1366×768` recommended). Small/mobile screens are not supported.
- **Local storage:** Clearing browser site data/cookies will erase your entries. Use **Settings → Download Backup** regularly.
- **Moving to another PC:** Export a backup on the old PC and restore it via **Settings → Upload Backup** on the new PC.

---

## Release Notes

### v2.0 — December 2026 (Bug Fixes & Security Hardening)

- **Monetary precision:** Fixed 100× scaling issues on asset sell-all, asset editing, fixed cashback, recurring expense editing, credit card quick-pay buttons, and high-spend thresholds; preserved up to 8 decimals for fractional assets (e.g., BTC).
- **Auto-payments:** Added duplicate-month protection, prevented false "paid" notifications when credit limit is insufficient, and linked cash auto-payments to wallet entries.
- **Dates:** Clamped 29th/30th/31st recurring entries in shorter months and prevented invalid dates.
- **Exports (CSV / TSV):** Fixed 100× scaling, added UTF-8 BOM for Excel compatibility, and mitigated CSV formula injection (`=`, `+`, `-`, `@`).
- **Security:** Added HTML escaping (`escapeHTML`) across user-supplied fields to prevent XSS, schema validation on backup restore, and pinned CDN dependencies with Subresource Integrity (SRI).
- **Stability:** Added `localStorage` quota error handling, monotonic ID generation, and cache-version alignment across pages.

---

## Known Limitations

- Automatic payments skipped due to insufficient credit limit are not retried automatically in the same month if the limit is later increased.
- Deleting a credit card does not automatically clean up older wallet adjustment records referencing it.
- Desktop layout only.

Report issues via the GitHub **Issues** tab.

---

## Tech Stack

- Vanilla HTML, CSS, and JavaScript (no build step)
- [Chart.js](https://www.chartjs.org/) 4.x
- [Flatpickr](https://flatpickr.js.org/) 4.6.13
- [Font Awesome](https://fontawesome.com/) 6.4.0
- Browser `localStorage`

---

## Project Structure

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

---

## Disclaimer

This project was built with AI-assisted ("vibe coding") workflows for personal use. While reviewed and hardened against common bugs and XSS issues, it is provided as-is—do not rely on it as your sole financial record.

## License

MIT — see [LICENSE](LICENSE).
