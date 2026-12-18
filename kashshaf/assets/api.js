/* عميل SSE: بيقرأ تدفّق الأحداث من /api/ask أو من الملف النموذجي بنفس الشكل. */
import { CONFIG } from "./config.js?v=20261218d";

export function parseFrame(frame) {
  const lines = frame.split("\n");
  let data = [];
  for (const line of lines) {
    if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
  }
  const raw = data.join("\n").trim();
  if (!raw || raw === "[DONE]") return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export async function askApi({ q, lang, filters, signal, onEvent }) {
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  signal && signal.addEventListener("abort", onAbort);
  const timer = setTimeout(() => ctrl.abort(), CONFIG.timeoutMs);
  try {
    const res = await fetch(CONFIG.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "text/event-stream" },
      body: JSON.stringify({ q, lang, filters }),
      signal: ctrl.signal,
      credentials: "omit"
    });
    if (!res.ok || !res.body) throw new Error("HTTP " + res.status);
    let buf = "";
    let reader, dec = null;
    if (typeof TextDecoderStream !== "undefined") {
      reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    } else {
      dec = new TextDecoder("utf-8");
      reader = res.body.getReader();
    }
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec ? dec.decode(value, { stream: true }) : value;
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const ev = parseFrame(buf.slice(0, i));
        buf = buf.slice(i + 2);
        if (ev) onEvent(ev);
      }
    }
    if (buf.trim()) { const ev = parseFrame(buf); if (ev) onEvent(ev); }
  } finally {
    clearTimeout(timer);
    signal && signal.removeEventListener("abort", onAbort);
  }
}

/* مشغّل الملف النموذجي: نفس أحداث العقد بالحرف، بتباعد زمني يشبه التوليد. */
export function playFixture(events, { signal, onEvent, speed = 1 }) {
  return new Promise((resolve) => {
    let i = 0, stopped = false;
    const stop = () => { stopped = true; resolve(); };
    signal && signal.addEventListener("abort", stop);
    const tick = () => {
      if (stopped) return;
      if (i >= events.length) { signal && signal.removeEventListener("abort", stop); return resolve(); }
      const ev = events[i++];
      const wait = (ev._delay ?? 60) * speed;
      setTimeout(() => {
        if (stopped) return;
        const clean = { ...ev };
        delete clean._delay;
        onEvent(clean);
        tick();
      }, wait);
    };
    tick();
  });
}
