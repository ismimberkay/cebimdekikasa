# Cebimdeki Kasa - Bug Fix Notes (Dec 2026)

## Changed files
- main.js (logic, money units, dates, XSS, backup validation, exports, ids)
- index.html, expenses.html, credit.html, recurring.html, savings.html, analysis.html, calendar.html, settings.html, guide.html, feedback.html (CDN pinning + SRI, cache version v=23)

## What was fixed in main.js
1. Money units: assets sell-all, asset edit, recurring fixed cashback, recurring edit form, debt quick buttons, high-spend threshold (200000 kurus = 2000 TL).
2. Dates: getClampedISODate() clamps 29/30/31 in short months (recurring expenses, recurring income, calendar, campaign end date).
3. Auto payments: duplicate-month guard, no fake "paid" toast when limit is insufficient, cashback rounded to whole kurus, cash payments linked via expenseId / planId.
4. Exports (CSV + TSV): amounts in TL with comma decimal, UTF-8 BOM, formula-injection guard (= + - @), newline/quote escaping, object URLs revoked.
5. Backup restore: schema validation, unknown fields dropped, invalid records filtered, boolean-only settings.
6. XSS: escapeHTML() applied to merchant, description, method, category, card names, plan names, filters, calendar details, toasts, edit modals.
7. IDs: generateUniqueId() is monotonic (Date.now()*1000, strictly increasing within the same ms). Replaced many raw Date.now() ids.
8. Storage: saveData() wrapped in try/catch; quota errors show a toast instead of silently losing data.
9. Wallet bulk delete: checkbox ids are captured before the modal closes (previously the NodeList was empty after closeModal()).
10. Card name matching uses namesMatch() (trim + case-insensitive) for statements, debt payments and limit checks.
11. Migration: v1 data is treated as TL by contract and converted once; percent cashback no longer multiplied by 100.

## HTML changes
- Font Awesome 6.4.0 CSS: integrity (sha512) + crossorigin + referrerpolicy.
- Flatpickr pinned to 4.6.13 (css, js, tr locale) with sha256 integrity. npmcdn.com dependency removed.
- Chart.js pinned to 4.6.3 (chart.umd.min.js) with sha256 integrity.
- design.css and main.js cache-bust bumped to v=23 on every page (was mixed v=21 / v=22).

## Still open (not done)
- No syntax/runtime test was executed. Run: `node --check main.js`
- Manual browser regression: add/delete expense, card payment, auto payment, buy/sell asset, backup/restore, CSV export.
- design.css not reviewed.
- Old GG.AA.YYYY wallet dates are only converted at display time (no migration).
- Auto payment skipped because of insufficient limit is marked as processed for that month (product decision).
- Deleting a card does not reconcile old wallet adjustment logs.
