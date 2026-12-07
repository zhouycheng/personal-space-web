import http from "node:http";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import sirv from "sirv";
import { presenceAPI, tokenForHost } from "./presence.mjs";

const { values } = parseArgs({
  options: {
    host: { type: "string", default: process.env.HOST || "127.0.0.1" },
    port: { type: "string", default: process.env.PORT || "4321" },
  },
});
const root = fileURLToPath(new URL("../dist/", import.meta.url));
if (!existsSync(root + "index.html"))
  throw Error("请先构建首页：npm run build");
const api = presenceAPI({ getToken: tokenForHost(values.host) });
const files = sirv(root, {
  dev: true,
  etag: true,
  extensions: ["html"],
  setHeaders(res, file) {
    if (file.startsWith("/_astro/") || /^\/roll\/[a-f0-9]{64}\.webp$/.test(file))
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  },
});
const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/api/health") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end('{"ok":true}');
  }
  api(req, res, () =>
    files(req, res, () => {
      res.writeHead(404);
      res.end();
    }),
  );
});
server.listen(Number(values.port), values.host, () =>
  console.log(
    "JustinSpace · http://" + values.host + ":" + server.address().port,
  ),
);
