import { useEffect, useRef, useState } from "react";
import { STYLES, MAX_INPUT_CHARS } from "./styles.js";

// "The Bureau": the chrome (header, source column, output well, ⌘K palette)
// is constant, cool monochrome, and never changes per register. Only the
// output DOCUMENT dresses itself — inside the sheet — as a straight-faced
// document genre. This map is UI-only; it never goes in styles.js, which is
// shared with the serverless function. Taglines are read from STYLES, not
// duplicated here.
const REGISTERS = {
  corporate: {
    kicker: "Northgate Holdings, Inc.",
    heading: "Interoffice Memorandum",
    stamp: "RECEIVED",
    empty: "Awaiting input for downstream processing.",
    stat: "Alignment nominal",
  },
  shakespeare: {
    kicker: "Printed at the Globe",
    heading: "A Folio, Newly Set",
    stamp: "SEAL'D",
    empty: "The page lies bare, awaiting thy words.",
    stat: "Iambs unverified",
  },
  pirate: {
    kicker: "From the Captain's Table",
    heading: "A Letter of Marque",
    stamp: "AYE",
    empty: "No words charted yet, matey.",
    stat: "Nautical content elevated",
  },
  "hr-passive-aggressive": {
    kicker: "People & Culture",
    heading: "Notice to All Staff",
    stamp: "NOTED",
    empty: "Awaiting your submission (as previously requested).",
    stat: "Sincerity 3%",
  },
};

// Allow ?style=pirate etc. so a themed link can be shared directly.
function initialStyleId() {
  const requested = new URLSearchParams(window.location.search).get("style");
  return STYLES.some((s) => s.id === requested) ? requested : STYLES[0].id;
}

// The document body, with the Shakespeare folio drop-cap treatment. The
// drop cap only appears once real text exists so an empty stream never
// floats a stray letter.
function DocBody({ styleId, output, streaming }) {
  const caret = streaming ? <span className="caret" aria-hidden="true" /> : null;
  if (styleId === "shakespeare" && output) {
    return (
      <p className="doc-body">
        <span className="dropcap">{output.slice(0, 1)}</span>
        {output.slice(1)}
        {caret}
      </p>
    );
  }
  return (
    <p className="doc-body">
      {output}
      {caret}
    </p>
  );
}

export default function App() {
  const [text, setText] = useState("");
  const [styleId, setStyleId] = useState(initialStyleId);
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState("idle"); // idle | streaming | error
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [runId, setRunId] = useState(0); // bumps each translation so the stamp replays

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteIndex, setPaletteIndex] = useState(0);

  const abortRef = useRef(null);
  const paletteInputRef = useRef(null);

  const overLimit = text.length > MAX_INPUT_CHARS;
  const empty = text.trim().length === 0;
  const streaming = status === "streaming";
  const selectedStyle = STYLES.find((s) => s.id === styleId);
  const register = REGISTERS[styleId];

  const q = paletteQuery.trim().toLowerCase();
  const matches = q
    ? STYLES.filter(
        (s) =>
          s.name.toLowerCase().includes(q) || s.tagline.toLowerCase().includes(q)
      )
    : STYLES;

  // ⌘K / Ctrl+K toggles the palette from anywhere.
  useEffect(() => {
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // On open: reset the query, highlight the current register, focus the input.
  useEffect(() => {
    if (!paletteOpen) return;
    setPaletteQuery("");
    setPaletteIndex(Math.max(0, STYLES.findIndex((s) => s.id === styleId)));
    const id = requestAnimationFrame(() => paletteInputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [paletteOpen, styleId]);

  function selectRegister(id) {
    abortRef.current?.abort(); // stop any in-flight stream
    setStyleId(id);
    setOutput("");
    setStatus("idle");
    setErrorMsg("");
    setCopied(false);
    const url = new URL(window.location.href);
    url.searchParams.set("style", id);
    window.history.replaceState({}, "", url);
    setPaletteOpen(false);
    setPaletteQuery("");
  }

  function onPaletteKey(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setPaletteIndex((i) => Math.min(i + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setPaletteIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const pick = matches[paletteIndex];
      if (pick) selectRegister(pick.id);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setPaletteOpen(false);
    }
  }

  async function translate() {
    if (empty) {
      setStatus("error");
      setErrorMsg("Give me some text to translate first.");
      return;
    }
    if (overLimit) return; // button is disabled, but belt and suspenders

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus("streaming");
    setErrorMsg("");
    setOutput("");
    setCopied(false);
    setRunId((n) => n + 1);

    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, styleId }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Something went wrong. Try again.");
      }

      // Parse the SSE stream: frames separated by \n\n, optional
      // `event:` line, `data:` line with JSON.
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let sep;
        while ((sep = buffer.indexOf("\n\n")) !== -1) {
          const frame = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);

          let event = "message";
          let data = "";
          for (const line of frame.split("\n")) {
            if (line.startsWith("event:")) event = line.slice(6).trim();
            else if (line.startsWith("data:")) data += line.slice(5).trim();
          }
          if (event === "error") {
            const parsed = JSON.parse(data || "{}");
            throw new Error(parsed.error || "Something went wrong mid-translation.");
          }
          if (event === "message" && data) {
            const parsed = JSON.parse(data);
            if (parsed.text) setOutput((prev) => prev + parsed.text);
          }
        }
      }
      setStatus("idle");
    } catch (err) {
      if (err.name === "AbortError") return;
      setStatus("error");
      setErrorMsg(err.message);
    }
  }

  async function copyOutput() {
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable — nothing sensible to do */
    }
  }

  const showDoc = output || streaming;
  const words = output.trim() ? output.trim().split(/\s+/).length : 0;
  const statusLine = streaming
    ? `Streaming · ${words} words`
    : output
    ? `Filed · ${words} words`
    : "Awaiting source text";

  return (
    <div className="bureau">
      <header className="masthead">
        <span className="wordmark">Vibe Translator</span>
        <span className="form-no">Register Conversion · Form VT-1</span>
      </header>

      <div className="workspace">
        {/* ------------------------------------------------ source column */}
        <section className="source">
          <div className="source-head">
            <span className="mono-label">01 — Source text</span>
            <span className={`char-count ${overLimit ? "over" : ""}`}>
              {overLimit
                ? `Whole novel! Keep it under ${MAX_INPUT_CHARS.toLocaleString()} characters.`
                : `${text.length.toLocaleString()} / ${MAX_INPUT_CHARS.toLocaleString()}`}
            </span>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type something ordinary…"
            aria-label="Text to translate"
          />

          <div className="source-controls">
            <span className="mono-label">02 — Target register</span>
            <button
              className="register-row"
              onClick={() => setPaletteOpen(true)}
              aria-haspopup="dialog"
            >
              <span className="register-name">{selectedStyle.name}</span>
              <span className="keycap">⌘K</span>
            </button>
            <button
              className="translate-btn"
              onClick={translate}
              disabled={streaming || overLimit || empty}
            >
              {streaming ? "TRANSLATING…" : "TRANSLATE →"}
            </button>
            {status === "error" && <p className="source-error">{errorMsg}</p>}
          </div>

          <p className="disclaimer">
            The Bureau accepts no liability for tone,
            <br />
            implied threats, or friendly reminders.
          </p>
        </section>

        {/* ------------------------------------------------ output column */}
        <section className="output">
          <span className="mono-label output-label">03 — Output document</span>

          <div className="sheet" data-register={styleId}>
            <div className="doc-head">
              <div className="doc-head-text">
                <span className="doc-kicker">{register.kicker}</span>
                <h2 className="doc-heading">{register.heading}</h2>
              </div>
              {showDoc && (
                <span key={runId} className="stamp" aria-hidden="true">
                  {register.stamp}
                </span>
              )}
            </div>

            {styleId === "corporate" && (
              <dl className="memo-meta">
                <div className="memo-first">
                  <dt>To</dt>
                  <dd>All Personnel</dd>
                </div>
                <div>
                  <dt>From</dt>
                  <dd>Office of Register Conversion</dd>
                </div>
                <div>
                  <dt>Re</dt>
                  <dd>{selectedStyle.tagline}</dd>
                </div>
                <div>
                  <dt>Date</dt>
                  <dd>Effective immediately</dd>
                </div>
              </dl>
            )}

            {styleId === "shakespeare" && <div className="folio-mark">· fol. I ·</div>}

            <div aria-live="polite">
              {showDoc ? (
                <DocBody styleId={styleId} output={output} streaming={streaming} />
              ) : (
                <p className="doc-empty">{register.empty}</p>
              )}
            </div>

            <div className="telemetry">
              <span>{statusLine}</span>
              <div className="telemetry-right">
                {output && !streaming && (
                  <button className="copy-btn" onClick={copyOutput}>
                    {copied ? "Copied" : "Copy text"}
                  </button>
                )}
                <span>{register.stat}</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* -------------------------------------------------- command palette */}
      {paletteOpen && (
        <div
          className="palette-scrim"
          onClick={() => setPaletteOpen(false)}
          role="presentation"
        >
          <div
            className="palette"
            role="dialog"
            aria-label="Change register"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="palette-search">
              <span className="palette-prompt" aria-hidden="true">
                ›
              </span>
              <input
                ref={paletteInputRef}
                value={paletteQuery}
                onChange={(e) => {
                  setPaletteQuery(e.target.value);
                  setPaletteIndex(0);
                }}
                onKeyDown={onPaletteKey}
                placeholder="Change register…"
                aria-label="Change register"
              />
            </div>
            <div className="palette-list">
              {matches.length === 0 ? (
                <p className="palette-empty">No register by that name.</p>
              ) : (
                matches.map((s, i) => (
                  <button
                    key={s.id}
                    className={`palette-option ${i === paletteIndex ? "active" : ""}`}
                    onMouseMove={() => setPaletteIndex(i)}
                    onClick={() => selectRegister(s.id)}
                  >
                    <span className="opt-name">{s.name}</span>
                    <span className="opt-tag">{s.tagline}</span>
                  </button>
                ))
              )}
            </div>
            <div className="palette-hint">↑↓ Navigate · ↵ Select · Esc Dismiss</div>
          </div>
        </div>
      )}
    </div>
  );
}
