# Vibe Translator

Paste any text, pick a vibe, get it back rewritten — corporate-speak, Shakespearean, pirate, or a passive-aggressive HR email. The text streams in word by word, which is most of the fun.

<!-- TODO: record a GIF of a translation happening and drop it here -->
![Demo GIF placeholder](docs/demo.gif)

## How it works

- **Frontend:** Vite + React, no state library. One input box, one style picker, one output panel.
- **Backend:** a single serverless function ([api/translate.js](api/translate.js)) that receives `{ text, styleId }`, looks up the style server-side, calls the Anthropic Messages API (Claude Opus 4.8), and streams the rewrite back over SSE. The API key never ships to the client.
- **Styles:** defined once in [src/styles.js](src/styles.js) — each style is a system prompt plus 1–2 few-shot examples. The examples do the heavy lifting for voice consistency.

## Run locally

```bash
npm install
export ANTHROPIC_API_KEY=sk-ant-...   # or `ant auth login`
npm run dev
```

`npm run dev` starts both the Vite dev server (http://localhost:5173) and a tiny local API server on :8788 that serves the same function Vercel would. Vite proxies `/api/*` to it.

## Deploy (Vercel)

```bash
vercel
vercel env add ANTHROPIC_API_KEY
vercel --prod
```

No other config needed — Vercel picks up `api/translate.js` automatically and Vite builds the static frontend.

## Adding a style

Add an object to `STYLES` in [src/styles.js](src/styles.js): an `id`, a `name`, a `system` prompt, and 1–2 few-shot examples. If the voice feels off, adjust the examples before touching the prompt instructions.

## Limits

- Input is capped at 2,000 characters (checked client- and server-side, with a friendly message rather than silent truncation).
- Empty input is rejected before any API call.
