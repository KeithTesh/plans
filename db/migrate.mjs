import { neon } from "@neondatabase/serverless";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing. Add it to .env.local before running the migration.");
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
