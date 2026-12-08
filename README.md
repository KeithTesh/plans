# My Money Plan

A responsive, offline-first personal budget planner for KSh. The complete app UI and client logic live in one `index.html`; `/api/state` stores one revision-checked JSON state per device in the existing Neon Postgres project.

## What changed

- Today, Month, Goals, and Setup are views over one dated ledger of expenses, income, and savings.
- Safe-to-spend, monthly progress, balances, runway, and goal progress are derived from ledger entries for the selected date or month.
- Today's allowance includes spending already logged that day; runway waits for five distinct spending days and uses elapsed days in the rolling 30-day window.
- The Today screen separates cash balance from planned spending remaining, and prompts to configure a plan before showing unassigned money.
- Unassigned cash is derived from the current ledger balance less planned costs and savings, so new expenses and deposits update it immediately.
- Plans have an effective month. Editing a closed month creates or updates that month's plan without changing later versions.
- Setup accepts daily rates and fixed monthly costs. Daily rates are multiplied by the number of calendar days in the selected month; fixed costs such as rent are added once.
- Quick add supports backdating, one-line entries such as `lunch 280`, editable transactions, and Undo after deletes.
- Income entries can optionally set a start and end date for their spending window. While viewing that window, the daily allowance uses its end date, and the Today view estimates savings from the logged spending pace.
- Past periods remain viewable offline. Daily snapshots, before-sync change records, JSON import/export, restore, and a private recovery key support recovery.
- Neon writes use an `updated_at` revision check. A stale write returns a conflict rather than overwriting another device's changes.

## Existing-data migration

The client migrates the former v1/v2 local or Neon JSON state to schema v3 before saving it. It keeps an untouched snapshot of the original state in history and maps:

- opening cash to a dated opening-balance income entry;
- Cash Now expense and income logs to ledger transactions;
- savings deposits to saving transactions;
- monthly category totals to month-end “month total” expenses, since their original transaction dates were not recorded;
- recorded monthly income to a dated income entry.

The old global plan did not have an effective date, so it starts in the month the migration first runs. This avoids inventing earlier plan history. Missing transaction dates are assigned the first day of the migration month and labeled as estimated. Review imported totals before relying on them; the old Cash log had no category link to reconcile with Month's manual totals.

The database schema is unchanged; schema versioning is stored in the JSON state. Request bodies are limited to 4 MB. If a cloud sync is rejected, the app keeps the pending local copy and shows the reason; export a backup before taking any recovery action.

## Local development

1. Use Node.js 20.6 or newer.
2. Keep the private `.env.local` file in this folder with pooled `DATABASE_URL` and direct `DATABASE_URL_UNPOOLED`.
3. Run `npm install`.
4. Run `npm run db:migrate` once for a new Neon database/branch. The configured database already has the required table.
5. Run `npm start` and open <http://127.0.0.1:3000>.

## Deploy to Vercel

1. Import `KeithTesh/plans` with the repository root as the project root and the **Other** framework preset. No build command or output directory is needed.
2. In Vercel Project Settings → Environment Variables, set server-only `DATABASE_URL` for Production and Preview to the pooled connection string for the same Neon project/branch.
3. Deploy. Vercel serves `index.html` and runs `api/state.mjs`; pushes to the connected GitHub branch trigger deployments.

For a different Neon branch or project, run `npm run db:migrate` locally against that target first. Do not run migrations as part of the Vercel build. `.env.local` is ignored by Git; the Portfolio's other credentials are not copied.

## Data, sync, and recovery

Each browser stores a random device recovery key and local cache. The key is a bearer credential for that plan: keep it private and use Setup → **Link this device** to access the same plan on another device. No account login is provided.

Changes save locally first and sync when connected. Conflicts preserve both copies until one is selected in Setup. Setup also provides **Export all history (JSON)**, import, restore, and **Clear local plan cache**; clearing checks the saved Neon revision and leaves the device key and cloud copy in place.

## Manual acceptance checklist

- **Stage 1 — safety:** Load an existing v1/v2 local fixture; check every original value appears in the preserved snapshot and migrated ledger. Test malformed import, sync conflict, delete → Undo, export, and restore → restore the “Before restore” snapshot.
- **Stage 2 — ledger:** Add `lunch 280`, unexpected income with a spending window, and savings. Confirm the window changes the daily allowance horizon and shows an estimate as expenses are logged; confirm each entry updates Today, Month, cash balance, and Goals once; edit and delete an entry.
- **Stage 3 — time travel:** Backdate an entry into a closed month and verify totals. Change that month's plan and confirm adjacent months remain unchanged. Browse a past date while offline.
- **Stage 4 — setup and rhythm:** Complete, pause, and resume the three setup steps; confirm completion returns to Today. Log payday and check received/unassigned amounts, month-end summary, and rollover.
- **Stage 5 — Kenya and polish:** Paste both an outgoing and incoming M-Pesa message; verify the prefill and category/date before saving. Check tab arrow-key navigation, visible focus, and 44px controls at narrow mobile and wide desktop sizes.
- **Today and mobile polish:** With KSh 6,000 remaining after KSh 300 spent today and 24 days remaining, verify KSh 263 allowance and KSh 37 over. Confirm an empty plan shows Setup instead of unassigned income, runway is unavailable before five distinct spending days, and no horizontal overflow at 360px.
- **Daily and fixed costs:** Set a daily Food amount and a fixed monthly Rent amount in Setup. Confirm monthly equivalents use the selected month's calendar days and agree in Today, Month, and Setup; check February and a 31-day month.

Use an isolated browser profile and a mocked `/api/state` for acceptance tests; do not write synthetic test data to the real Neon plan.
