// Serverless function (Vercel Node runtime, also served locally by
// dev-server.mjs). Receives { text, styleId }, looks up the style
// server-side, streams the rewrite back as SSE. The API key never
// leaves the server.
import Anthropic from "@anthropic-ai/sdk";
import { getStyle, MAX_INPUT_CHARS } from "../src/styles.js";

// Constructed lazily: `new Anthropic()` throws when no credentials are
// found, and we want a clean error on the request, not a crash at import.
let anthropic;
function getClient() {
  anthropic ??= new Anthropic();
  return anthropic;
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    // Vercel parses JSON bodies for us
    return typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  let body;
  try {
    body = await readBody(req);
  } catch {
    return sendJson(res, 400, { error: "Invalid JSON body" });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  const style = getStyle(body.styleId);

  if (!text) {
    return sendJson(res, 400, { error: "Give me some text to translate first." });
  }
  if (text.length > MAX_INPUT_CHARS) {
    return sendJson(res, 400, {
      error: `That's a whole novel! Keep it under ${MAX_INPUT_CHARS.toLocaleString()} characters.`,
    });
  }
  if (!style) {
    return sendJson(res, 400, { error: "Unknown style." });
  }

  // Few-shot examples as prior conversation turns, then the real input.
  const messages = [];
  for (const ex of style.examples) {
    messages.push({ role: "user", content: ex.input });
    messages.push({ role: "assistant", content: ex.output });
  }
  messages.push({ role: "user", content: text });

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  });
  res.flushHeaders?.();

  try {
    const stream = getClient().messages.stream({
      model: "claude-opus-4-8",
      // Rewrites are meant to be concise (input caps at ~2k chars); a
      // tight ceiling also stops runaway padding.
      max_tokens: 1024,
      system: style.system,
      messages,
    });

    stream.on("text", (delta) => {
      res.write(`data: ${JSON.stringify({ text: delta })}\n\n`);
    });

    await stream.finalMessage();
    res.write(`event: done\ndata: {}\n\n`);
  } catch (err) {
    console.error("translate error:", err);
    const message =
      err?.status === 429
        ? "The translator is overwhelmed right now. Try again in a moment."
        : /api.?key/i.test(err?.message ?? "")
          ? "Server is missing its ANTHROPIC_API_KEY."
          : "Something went wrong mid-translation. Try again.";
    res.write(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`);
  } finally {
    res.end();
  }
}
