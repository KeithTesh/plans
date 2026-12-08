# My Money Plan

Responsive personal budget planner. The static page is served from `index.html`; its `/api/state` endpoint stores plans in the Portfolio's Neon Postgres project.

## Local development

1. Use Node.js 20.6 or newer.
2. Keep the private `.env.local` file in this folder with the pooled `DATABASE_URL` and direct `DATABASE_URL_UNPOOLED`.
3. Run `npm install`.
4. Run `npm run db:migrate` once for the Neon database/branch you want to use.
5. Run `npm start` and open <http://127.0.0.1:3000>.

The migration has already been applied to the Neon database configured in the local `.env.local`.

## Deploy from GitHub to Vercel

1. Import `KeithTesh/plans` as a new Vercel project. Keep the repository root as the project root and use the **Other** framework preset; no build command or output directory is required.
2. In Vercel Project Settings → Environment Variables, add `DATABASE_URL` for Production and Preview. Use the pooled connection string for the same Neon project/branch. Keep it server-only; do not prefix it with `NEXT_PUBLIC_`.
3. Deploy. Vercel serves `index.html` and runs `api/state.mjs` as a Node.js Function. Pushing later commits to the connected GitHub branch triggers deployments.

For a different Neon branch or project, run `npm run db:migrate` locally against that target before deploying. Do not run schema migrations as part of the Vercel build.

`.env.local` is ignored by Git. The app uses the pooled `DATABASE_URL`; migrations use the direct `DATABASE_URL_UNPOOLED`. The Portfolio's other credentials are not copied.

## Data and access

Each browser gets a random device token stored in its local storage. Plans sync to Neon for that browser, but there is no sign-in or cross-device recovery; clearing browser storage loses access to that device's saved plan. The API requires the token to read or update that browser's data. Add user authentication before sharing access to one plan across devices or users.

## Cash flow and cache

Cash Now tracks opening cash, expenses, and unexpected income separately for the selected date range. It summarizes daily cash flow, remaining balance, a safe daily budget, and estimated runway based on average spending so far. The daily view is limited to 92 dates at a time for readability.

Setup's **Clear local cache** action first syncs the latest plan to Neon, then removes only the cached plan from that browser. The device token and Neon copy remain, so the page can restore the plan on its next load.
