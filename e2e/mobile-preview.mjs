// Serves the phone app's browser preview on 3200 and passes /api to the website on 3100, as one address.
import { createServer, request } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
const dist = join(import.meta.dirname, "../apps/mobile/dist-web");
const slot = Number(process.env.E2E_SLOT || 0);
const types = { ".js": "text/javascript", ".html": "text/html", ".png": "image/png", ".ico": "image/x-icon", ".css": "text/css" };
createServer((req, res) => {
  if (req.url.startsWith("/api/")) {
    const up = request({ host: "localhost", port: Number(process.env.API_PORT) || 3100 + slot, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on("error", () => { res.writeHead(502); res.end(); });
    return void req.pipe(up);
  }
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
  const file = join(dist, path);
  const hit = file.startsWith(dist) && extname(file) && existsSync(file) ? file : join(dist, "index.html");
  res.writeHead(200, { "content-type": types[extname(hit)] ?? "application/octet-stream" });
  res.end(readFileSync(hit));
}).listen(3200 + slot);
