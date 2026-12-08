import { neon } from "@neondatabase/serverless";

const databaseUrl = process.env.DATABASE_URL_UNPOOLED;
if (!databaseUrl) {
  throw new Error("DATABASE_URL_UNPOOLED is missing. Add the direct Neon URL to .env.local before migrating.");
}

const sql = neon(databaseUrl);
await sql`
  CREATE TABLE IF NOT EXISTS public.money_plan_state (
    device_id uuid PRIMARY KEY,
    state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object'),
    updated_at timestamptz NOT NULL DEFAULT now()
  )
`;

console.log("Money plan table is ready.");
