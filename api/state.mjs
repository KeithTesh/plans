import { neon } from "@neondatabase/serverless";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maxBodyBytes = 4 * 1024 * 1024;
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

async function readLimitedBody(request) {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBodyBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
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
          SELECT state, updated_at::text AS revision
          FROM public.money_plan_state
          WHERE device_id = ${token}::uuid
          LIMIT 1
        `;
        return json({
          state: rows[0]?.state ?? null,
          revision: rows[0]?.revision ?? null,
        });
      }

      if (request.method !== "PUT") {
        return json({ error: "Method not allowed." }, 405, { Allow: "GET, PUT" });
      }

      const body = await readLimitedBody(request);
      if (body === null) return json({ error: "Request body exceeds the 4 MB limit." }, 413);

      let payload;
      try {
        payload = JSON.parse(body);
      } catch {
        return json({ error: "Request body must be valid JSON." }, 400);
      }
      const conditional = payload && typeof payload === "object"
        && Object.prototype.hasOwnProperty.call(payload, "state")
        && Object.prototype.hasOwnProperty.call(payload, "revision");
      const state = conditional ? payload.state : payload;
      if (!state || typeof state !== "object" || Array.isArray(state)) {
        return json({ error: "State must be a JSON object." }, 400);
      }

      if (!conditional) {
        await database`
          INSERT INTO public.money_plan_state (device_id, state, updated_at)
          VALUES (${token}::uuid, ${JSON.stringify(state)}::jsonb, now())
          ON CONFLICT (device_id)
          DO UPDATE SET state = EXCLUDED.state, updated_at = now()
        `;
        return json({ ok: true, revision: null });
      }

      let rows;
      if (payload.revision === null) {
        rows = await database`
          INSERT INTO public.money_plan_state (device_id, state, updated_at)
          VALUES (${token}::uuid, ${JSON.stringify(state)}::jsonb, now())
          ON CONFLICT (device_id) DO NOTHING
          RETURNING updated_at::text AS revision
        `;
      } else if (typeof payload.revision === "string") {
        rows = await database`
          INSERT INTO public.money_plan_state (device_id, state, updated_at)
          VALUES (${token}::uuid, ${JSON.stringify(state)}::jsonb, now())
          ON CONFLICT (device_id)
          DO UPDATE SET state = EXCLUDED.state, updated_at = now()
          WHERE public.money_plan_state.updated_at = ${payload.revision}::timestamptz
          RETURNING updated_at::text AS revision
        `;
      } else {
        return json({ error: "Revision must be a timestamp or null." }, 400);
      }

      if (rows.length) {
        return json({ ok: true, revision: rows[0].revision });
      }
      const latest = await database`
        SELECT state, updated_at::text AS revision
        FROM public.money_plan_state
        WHERE device_id = ${token}::uuid
        LIMIT 1
      `;
      return json({
        error: "This plan changed on another device.",
        state: latest[0]?.state ?? null,
        revision: latest[0]?.revision ?? null,
      }, 409);
    } catch (error) {
      console.error("Money plan API request failed:", error.name || "Error");
      return json({ error: "The service could not complete this request." }, 503);
    }
  },
};
