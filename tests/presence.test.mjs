import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { presenceAPI, tokenForHost } from "../scripts/presence.mjs";

async function serve(t, options) {
  const middleware = presenceAPI({ getToken: () => "test-write-key", ...options });
  const server = createServer((req, res) => void middleware(req, res, () => {
    res.writeHead(404).end();
  }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    return new Promise(resolve => server.close(resolve));
  });
  return `http://127.0.0.1:${server.address().port}/api/presence`;
}

function put(url, payload, token = "test-write-key") {
  return fetch(url, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function watch(t, url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
  assert.match(response.headers.get("content-type"), /^text\/event-stream/);
  assert.equal(response.headers.get("x-accel-buffering"), "no");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  t.after(() => reader.cancel().catch(() => {}));
  let buffer = "";
  return async () => {
    for (;;) {
      const boundary = buffer.indexOf("\n\n");
      if (boundary === -1) {
        const { value, done } = await reader.read();
        assert.equal(done, false, "stream ended before the next event");
        buffer += value;
        continue;
      }
      const data = buffer.slice(0, boundary).split("\n").find(line => line.startsWith("data: "));
      buffer = buffer.slice(boundary + 2);
      if (data) return JSON.parse(data.slice(6));
    }
  };
}

test("presence authenticates writes and streams initial, changed and expired app names", async t => {
  const url = await serve(t, { expiryMs: 900, keepaliveMs: 40 });
  const next = await watch(t, url);
  assert.deepEqual(await next(), { app: null });

  assert.equal((await put(url, { app: "Chrome" }, "incorrect")).status, 401);
  for (const payload of [
    { app: "Figma", activity: "design" }, { app: " " }, { app: 1 },
    { app: "A\nB" }, { app: "界".repeat(171) }, { title: "private" },
  ]) {
    assert.equal((await put(url, payload)).status, 400);
  }
  assert.equal((await put(url, { app: "a".repeat(4096) })).status, 413);
  const chunked = await fetch(url, {
    method: "PUT",
    headers: { Authorization: "Bearer test-write-key" },
    duplex: "half",
    body: new ReadableStream({
      start(controller) {
        controller.enqueue("a".repeat(4097));
        controller.close();
      },
    }),
  });
  assert.equal(chunked.status, 413);

  assert.equal((await put(url, { app: "Chrome" })).status, 204);
  assert.deepEqual(await next(), { app: "Chrome" });
  assert.equal((await put(url, { app: "Chrome" })).status, 204);
  assert.equal((await put(url, { app: "Unlisted 编辑器" })).status, 204);
  assert.deepEqual(await next(), { app: "Unlisted 编辑器" });
  const resumed = await watch(t, url);
  assert.deepEqual(await resumed(), { app: "Unlisted 编辑器" });
  assert.deepEqual(await next(), { app: null });
  assert.deepEqual(await resumed(), { app: null });
});

test("presence bounds simultaneous subscribers and tells excess viewers when to reconnect", async t => {
  const url = await serve(t, { maxSubscribers: 1 });
  const next = await watch(t, url);
  assert.deepEqual(await next(), { app: null });
  const overflow = await fetch(url);
  assert.equal(await overflow.text(), "retry: 10000\n\n");
  assert.equal((await put(url, { app: "Chrome" })).status, 204);
  assert.deepEqual(await next(), { app: "Chrome" });
});

test("only localhost servers can use the saved local token", t => {
  const home = mkdtempSync(join(tmpdir(), "presence-token-"));
  const saved = { WINDOW_MONITOR_HOME: process.env.WINDOW_MONITOR_HOME, WINDOW_MONITOR_TOKEN: process.env.WINDOW_MONITOR_TOKEN };
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(home, { recursive: true });
  });
  process.env.WINDOW_MONITOR_HOME = home;
  delete process.env.WINDOW_MONITOR_TOKEN;
  writeFileSync(join(home, "token"), "local-test-token\n", { mode: 0o600 });
  assert.equal(tokenForHost("127.0.0.1")(), "local-test-token");
  assert.equal(tokenForHost("0.0.0.0")(), undefined);
  assert.equal(tokenForHost(true)(), undefined);
  process.env.WINDOW_MONITOR_TOKEN = "runtime-test-token";
  assert.equal(tokenForHost("127.0.0.1")(), "runtime-test-token");
  assert.equal(tokenForHost("0.0.0.0")(), "runtime-test-token");
});
