import { useRef, useState } from "react";
import { STYLES, MAX_INPUT_CHARS } from "./styles.js";

export default function App() {
  const [text, setText] = useState("");
  const [styleId, setStyleId] = useState(STYLES[0].id);
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState("idle"); // idle | streaming | error
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const abortRef = useRef(null);

  const overLimit = text.length > MAX_INPUT_CHARS;
  const empty = text.trim().length === 0;
  const streaming = status === "streaming";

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

  return (
    <main className="app">
      <header>
        <h1>Vibe Translator</h1>
        <p className="subtitle">Say it again, but make it weird.</p>
      </header>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste something normal here…"
        rows={5}
        aria-label="Text to translate"
      />
      <div className={`char-count ${overLimit ? "over" : ""}`}>
        {overLimit
          ? `That's a whole novel! Keep it under ${MAX_INPUT_CHARS.toLocaleString()} characters.`
          : `${text.length.toLocaleString()} / ${MAX_INPUT_CHARS.toLocaleString()}`}
      </div>

      <div className="style-picker" role="radiogroup" aria-label="Style">
        {STYLES.map((s) => (
          <button
            key={s.id}
            role="radio"
            aria-checked={styleId === s.id}
            className={`style-chip ${styleId === s.id ? "selected" : ""}`}
            onClick={() => setStyleId(s.id)}
            title={s.tagline}
          >
            {s.name}
          </button>
        ))}
      </div>

      <button
        className="translate-btn"
        onClick={translate}
        disabled={streaming || overLimit || empty}
      >
        {streaming ? "Translating…" : "Translate"}
      </button>

      {status === "error" && <p className="error">{errorMsg}</p>}

      {(output || streaming) && (
        <section className="output" aria-live="polite">
          <div className="output-text">
            {output}
            {streaming && <span className="cursor">▋</span>}
          </div>
          {output && !streaming && (
            <button className="copy-btn" onClick={copyOutput}>
              {copied ? "Copied!" : "Copy"}
            </button>
          )}
        </section>
      )}
    </main>
  );
}
