import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import stateApi from "./api/state.mjs";

const pagePath = new URL("./index.html", import.meta.url);
const maxBodyBytes = 4 * 1024 * 1024;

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
        reject(new RangeError("Request body exceeds the 4 MB limit."));
      } else {
        resolve(Buffer.concat(chunks).toString("utf8"));
      }
    });
    request.on("error", reject);
  });
}

async function handleRequest(request, response) {
  const url = new URL(request.url, "http://localhost");
  if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
    respond(response, 200, await readFile(pagePath, "utf8"), "text/html; charset=utf-8");
    return;
  }
  if (url.pathname !== "/api/state") {
    respond(response, 404, { error: "Not found." });
    return;
  }

  const headers = new Headers();
  if (request.headers.authorization) {
    headers.set("authorization", request.headers.authorization);
  }
  if (request.headers["content-type"]) {
    headers.set("content-type", request.headers["content-type"]);
  }
  const init = { method: request.method, headers };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await readBody(request);
  }
  const apiRequest = new Request(new URL(request.url, "http://localhost"), init);
  const apiResponse = await stateApi.fetch(apiRequest);
  apiResponse.headers.forEach((value, name) => response.setHeader(name, value));
  response.writeHead(apiResponse.status);
  response.end(Buffer.from(await apiResponse.arrayBuffer()));
}

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    if (error instanceof RangeError && !response.headersSent) {
      respond(response, 413, { error: error.message });
      return;
    }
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
