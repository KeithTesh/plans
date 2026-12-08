import { neon } from "@neondatabase/serverless";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maxBodyBytes = 1024 * 1024;
let sql;

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

function getDatabase() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured.");
  }
  sql ||= neon(process.env.DATABASE_URL);
  return sql;
}

export default {
  async fetch(request) {
    try {
      const url = new URL(request.url);
      if (url.pathname !== "/api/state") {
        return json({ error: "Not found." }, 404);
      }

      const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
      if (!token || !uuidPattern.test(token)) {
        return json({ error: "A valid device token is required." }, 401);
      }

      const database = getDatabase();
      if (request.method === "GET") {
        const rows = await database`
          SELECT state
          FROM public.money_plan_state
          WHERE device_id = ${token}::uuid
          LIMIT 1
        `;
        return json({ state: rows[0]?.state ?? null });
      }

      if (request.method !== "PUT") {
        return json({ error: "Method not allowed." }, 405, { Allow: "GET, PUT" });
      }

      const body = await request.text();
      if (new TextEncoder().encode(body).byteLength > maxBodyBytes) {
        return json({ error: "Request body exceeds the 1 MB limit." }, 413);
      }

      let state;
      try {
        state = JSON.parse(body);
      } catch {
        return json({ error: "Request body must be valid JSON." }, 400);
      }
      if (!state || typeof state !== "object" || Array.isArray(state)) {
        return json({ error: "State must be a JSON object." }, 400);
      }

      await database`
        INSERT INTO public.money_plan_state (device_id, state, updated_at)
        VALUES (${token}::uuid, ${JSON.stringify(state)}::jsonb, now())
        ON CONFLICT (device_id)
        DO UPDATE SET state = EXCLUDED.state, updated_at = now()
      `;
      return json({ ok: true });
    } catch (error) {
      console.error("Money plan API request failed:", error.name || "Error");
      return json({ error: "The service could not complete this request." }, 503);
    }
  },
};
