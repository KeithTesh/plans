# My Money Plan

The page is served by a small local Node.js API. The API keeps the Neon connection string on the server and syncs each browser's plan to the `money_plan_state` table in the Neon project used by the Portfolio.

## Run locally

1. Install Node.js 20.6 or newer.
2. Keep the private `.env.local` file in this folder with the pooled `DATABASE_URL`.
3. Run `npm install`.
4. Run `npm run db:migrate` once to create the app's table in Neon.
5. Run `npm start` and open <http://127.0.0.1:3000>.

The server binds only to `127.0.0.1`; it is intended for private local use, not public hosting. Each browser uses an unguessable device token, so data is available to that browser and its local storage. Do not expose this API publicly without adding user authentication.

`.env.local` is private and ignored by Git. Only the portfolio's pooled `DATABASE_URL` is needed; its unrelated credentials are not used by this app.
