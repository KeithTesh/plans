import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

const pagePath = new URL("./My%20Money%20Plan.html", import.meta.url);
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing. Add it to .env.local before starting the server.");
}

const sql = neon(databaseUrl);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maxBodyBytes = 1024 * 1024;

function respond(response, status, body, contentType = "application/json; charset=utf-8") {
  response.writeHead(status, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(contentType.startsWith("application/json") ? JSON.stringify(body) : body);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];

    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBodyBytes) {
        tooLarge = true;
      } else if (!tooLarge) {
        chunks.push(chunk);
      }
    });
    request.on("end", () => {
      if (tooLarge) {
        reject(new RangeError("Request body exceeds the 1 MB limit."));
      } else {
        resolve(Buffer.concat(chunks).toString("utf8"));
      }
    });
    request.on("error", reject);
  });
}

async function handleRequest(request, response) {
  const url = new URL(request.url, "http://localhost");

  if (request.method === "GET" && url.pathname === "/") {
    const html = await readFile(pagePath, "utf8");
    respond(response, 200, html, "text/html; charset=utf-8");
    return;
  }

  if (url.pathname !== "/api/state") {
    respond(response, 404, { error: "Not found." });
    return;
  }

  const token = request.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token || !uuidPattern.test(token)) {
    respond(response, 401, { error: "A valid device token is required." });
    return;
  }

  if (request.method === "GET") {
    const rows = await sql`
      SELECT state
      FROM public.money_plan_state
      WHERE device_id = ${token}::uuid
      LIMIT 1
    `;
    respond(response, 200, { state: rows[0]?.state ?? null });
    return;
  }

  if (request.method !== "PUT") {
    response.setHeader("Allow", "GET, PUT");
    respond(response, 405, { error: "Method not allowed." });
    return;
  }

  let state;
  try {
    state = JSON.parse(await readBody(request));
  } catch (error) {
    respond(response, error instanceof RangeError ? 413 : 400, {
      error: error instanceof RangeError ? error.message : "Request body must be valid JSON.",
    });
    return;
  }
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    respond(response, 400, { error: "State must be a JSON object." });
    return;
  }

  await sql`
    INSERT INTO public.money_plan_state (device_id, state, updated_at)
    VALUES (${token}::uuid, ${JSON.stringify(state)}::jsonb, now())
    ON CONFLICT (device_id)
    DO UPDATE SET state = EXCLUDED.state, updated_at = now()
  `;
  respond(response, 200, { ok: true });
}

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    console.error("Money plan request failed:", error.name || "Error");
    if (!response.headersSent) {
      respond(response, 503, { error: "The service could not complete this request." });
    } else {
      response.destroy();
    }
  });
});

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port.");
}

server.listen(port, "127.0.0.1", () => {
  console.log(`My Money Plan is available at http://127.0.0.1:${port}`);
});
