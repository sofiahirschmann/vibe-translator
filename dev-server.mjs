// Tiny local stand-in for Vercel's function runtime so `npm run dev`
// works without the Vercel CLI. Serves api/translate.js at :8788;
// Vite proxies /api/* here (see vite.config.js).
import http from "node:http";
import fs from "node:fs";

// Load .env if present (Node 18 has no --env-file). Values already in the
// environment win.
try {
  for (const line of fs.readFileSync(new URL(".env", import.meta.url), "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !(match[1] in process.env)) process.env[match[1]] = match[2];
  }
} catch {
  /* no .env — rely on the shell environment */
}

const { default: handler } = await import("./api/translate.js");

const PORT = process.env.API_PORT || 8788;

http
  .createServer((req, res) => {
    if (req.url.startsWith("/api/translate")) {
      handler(req, res).catch((err) => {
        console.error(err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: "Internal error" }));
        } else {
          res.end();
        }
      });
      return;
    }
    res.statusCode = 404;
    res.end("Not found");
  })
  .listen(PORT, () => {
    console.log(`API dev server on http://localhost:${PORT}`);
  });
