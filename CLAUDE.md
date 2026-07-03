# CLAUDE.md — Vibe Translator

## What this is
A small web toy that rewrites any pasted text into a chosen register: corporate-speak, Shakespearean, and possibly more styles later (legalese, pirate, passive-aggressive HR email). One input box, one style picker, one output. The joke is the product; keep the UI out of the way.

## Stack
- Vanilla React (Vite), no state library — this app has ~3 pieces of state
- One LLM API call per translation (Anthropic Messages API)
- No backend if possible: proxy the API call through a single serverless function (Vercel/Netlify) so the API key never ships to the client
- No database, no auth, no accounts

## Architecture
- `src/App.jsx` — input, style selector, output panel
- `src/styles.js` — the style definitions: each style is an object with a name, a system prompt, and 1-2 few-shot examples
- `api/translate.js` — serverless function that receives `{ text, styleId }`, looks up the style server-side, calls the LLM, returns the rewrite

## Conventions
- Each style's system prompt lives in ONE place (`styles.js` mirrored server-side or imported by the function). Never inline prompts in components.
- Few-shot examples matter more than prompt instructions for style consistency. When a style output feels off, add/adjust an example before rewriting instructions.
- Cap input at ~2,000 characters client-side. Reject longer with a friendly message, don't truncate silently.
- Temperature around 0.8 for the fun styles. Corporate-speak works better lower (~0.5) — it should feel deadeningly consistent, that's the joke.

## Gotchas
- Never send the API key to the browser. All LLM calls go through the serverless function.
- Streaming the output looks much better than a spinner for this app — the text appearing word by word IS the entertainment. Use SSE streaming from the function if the platform supports it.
- Handle the empty-input case and the "user pasted an entire novel" case before launch; those are the first two things anyone tries.

## Definition of done
- Live URL, mobile-usable
- At least 3 styles, each with distinct, reliable voice
- A copy button on the output
- README with a GIF of a translation happening
