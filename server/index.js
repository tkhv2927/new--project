import http from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { VtopSession, VtopError } from "./vtop.js";

const PUBLIC = fileURLToPath(new URL("../public", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const IDLE_MS = 30 * 60 * 1000;

// VTOP sessions live only in memory. Passwords are passed through and never stored.
const sessions = new Map();

function getSession(req) {
  const entry = sessions.get(req.headers["x-session"]);
  if (!entry || Date.now() - entry.used > IDLE_MS) throw new VtopError("Your session expired. Sign in again.", 401);
  entry.used = Date.now();
  return entry.vtop;
}

async function readBody(req) {
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new VtopError("Expected JSON.", 415);
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw new VtopError("Request too large.", 413);
  }
  try {
    return JSON.parse(raw || "{}");
  } catch {
    throw new VtopError("Invalid JSON.", 400);
  }
}

const routes = {
  "POST /api/captcha": async () => {
    for (const [id, s] of sessions) if (Date.now() - s.used > IDLE_MS) sessions.delete(id);
    if (sessions.size >= 20) sessions.delete(sessions.keys().next().value);
    const vtop = new VtopSession();
    const image = await vtop.startLogin();
    const session = randomUUID();
    sessions.set(session, { vtop, used: Date.now() });
    return { session, image };
  },
  "POST /api/login": async (req) => {
    const vtop = getSession(req);
    const { username, password, captcha } = await readBody(req);
    if (!username || !password || !captcha) throw new VtopError("Fill in all three fields.", 400);
    return vtop.login(String(username).trim().toUpperCase(), String(password), String(captcha).trim().toUpperCase());
  },
  "POST /api/otp": async (req) => {
    const vtop = getSession(req);
    const { otp } = await readBody(req);
    return vtop.submitOtp(String(otp ?? "").trim());
  },
  "GET /api/semesters": async (req) => ({ semesters: await getSession(req).semesters() }),
  "POST /api/sync": async (req) => {
    const vtop = getSession(req);
    const { semesterId } = await readBody(req);
    if (!/^[A-Z]{2}\d{8}$/.test(semesterId)) throw new VtopError("Choose a semester.", 400);
    return vtop.sync(semesterId);
  },
  "POST /api/logout": async (req) => {
    sessions.delete(req.headers["x-session"]);
    return { ok: true };
  },
};

export const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://local");
  const send = (status, body, type = "application/json") => {
    res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
    res.end(type === "application/json" ? JSON.stringify(body) : body);
  };
  try {
    if (pathname.startsWith("/api/")) {
      const handler = routes[`${req.method} ${pathname}`];
      return handler ? send(200, await handler(req)) : send(404, { error: "Not found" });
    }
    const file = join(PUBLIC, normalize(pathname === "/" ? "index.html" : pathname));
    if (!file.startsWith(PUBLIC + sep)) return send(404, { error: "Not found" });
    const content = await readFile(file);
    send(200, content, TYPES[extname(file)] || "application/octet-stream");
  } catch (err) {
    if (err.code === "ENOENT" || err.code === "EISDIR") return send(404, { error: "Not found" });
    if (!(err instanceof VtopError)) console.error(err.message);
    send(err.status || 500, { error: err instanceof VtopError ? err.message : "Something went wrong." });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || "127.0.0.1";
  server.listen(port, host, () => console.log(`VIT Desk running at http://${host === "0.0.0.0" ? "localhost" : host}:${port}`));
}
