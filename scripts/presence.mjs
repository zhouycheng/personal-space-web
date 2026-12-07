import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const path = "/api/presence";
const maxBodyBytes = 4096;
const maxAppBytes = 512;
const digest = value => createHash("sha256").update(value).digest();
const event = app => `data: ${JSON.stringify({ app })}\n\n`;

function validApp(app) {
  return app === null || (
    typeof app === "string" && app.trim().length > 0 && app.isWellFormed() &&
    !/\p{Cc}/u.test(app) && Buffer.byteLength(app) <= maxAppBytes
  );
}

export function tokenForHost(host) {
  const loopback = host === undefined || ["localhost", "127.0.0.1", "::1"].includes(host);
  return () => {
    const token = process.env.WINDOW_MONITOR_TOKEN;
    if (token || !loopback) return token;
    const home = process.env.WINDOW_MONITOR_HOME || join(homedir(), "Library/Application Support/WindowMonitor");
    try {
      return readFileSync(join(home, "token"), "utf8").trim();
    } catch {
      return undefined;
    }
  };
}

export function presenceAPI({
  getToken = () => process.env.WINDOW_MONITOR_TOKEN,
  expiryMs = 60_000,
  keepaliveMs = 20_000,
  maxSubscribers = 128,
} = {}) {
  // shortcut: one process owns the snapshot, use shared state if the site runs multiple replicas.
  let app = null;
  let expiry;
  let keepalive;
  const subscribers = new Set();

  function write(res, frame) {
    if (!res.write(frame)) res.destroy();
  }

  function broadcast(frame) {
    for (const res of subscribers) write(res, frame);
  }

  function update(nextApp) {
    const changed = app !== nextApp;
    app = nextApp;
    clearTimeout(expiry);
    if (app !== null) expiry = setTimeout(() => update(null), expiryMs).unref();
    if (changed) broadcast(event(app));
  }

  function subscribe(res) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    });
    if (subscribers.size >= maxSubscribers) {
      res.end("retry: 10000\n\n");
      return;
    }
    subscribers.add(res);
    if (subscribers.size === 1) {
      keepalive = setInterval(() => broadcast(": keepalive\n\n"), keepaliveMs).unref();
    }
    res.once("close", () => {
      subscribers.delete(res);
      if (subscribers.size === 0) clearInterval(keepalive);
    });
    write(res, "retry: 3000\n" + event(app));
  }

  return async (req, res, next) => {
    if (req.url?.split("?")[0] !== path) return next();
    if (req.method === "GET") return subscribe(res);

    res.setHeader("Cache-Control", "no-store");
    const finish = status => {
      res.statusCode = status;
      res.end();
    };
    if (req.method !== "PUT") {
      res.setHeader("Allow", "GET, PUT");
      return finish(405);
    }
    const token = getToken();
    const auth = req.headers.authorization;
    if (!token || !auth || !timingSafeEqual(digest(auth), digest(`Bearer ${token}`))) {
      return finish(401);
    }

    const tooLarge = () => {
      res.setHeader("Connection", "close");
      finish(413);
    };
    if (Number(req.headers["content-length"]) > maxBodyBytes) return tooLarge();
    try {
      let bytes = 0;
      const chunks = [];
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        bytes += chunk.length;
        if (bytes > maxBodyBytes) return tooLarge();
        chunks.push(chunk);
      }
      const json = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
      const data = JSON.parse(json);
      if (!data || Object.keys(data).length !== 1 || !validApp(data.app)) return finish(400);
      update(data.app);
      return finish(204);
    } catch {
      if (!res.headersSent && !res.destroyed) finish(400);
    }
  };
}
