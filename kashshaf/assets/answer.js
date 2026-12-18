/* مولّد الإجابة في الوضع التجريبي.
   في وضع الـAPI الإجابة بتيجي من المحرك (أحداث delta)، والملف ده مش بيشتغل.
   كل جملة هنا مربوطة بسجل، والمقتطف نص حرفي من مستخلصه. */
import { DEMO } from "./fixture.js?v=20261218d";

export function matchesFilters(src, f) {
  if (!f) return true;
  if (f.lang && f.lang !== "all" && src.lang !== f.lang) return false;
  const y = Number(src.year) || 0;
  if (f.yearFrom && y && y < Number(f.yearFrom)) return false;
  if (f.yearTo && y && y > Number(f.yearTo)) return false;
  if (f.degrees && f.degrees.length) {
    const d = src.degree || "";
    const hit = f.degrees.some((x) => (x === "أخرى" ? !["ماجستير", "دكتوراه"].includes(d) : d === x));
    if (!hit) return false;
  }
  if (f.university) {
    const u = (src.university || "").toLowerCase();
    if (!u.includes(f.university.trim().toLowerCase())) return false;
  }
  return true;
}

export function filterSources(sources, f) {
  return sources.filter((s) => matchesFilters(s, f));
}

/* يرجّع { text, citations } — text فيه علامات [n] بالترتيب الجديد. */
export function composeDemoAnswer({ sources, filters, history }) {
  const base = filterSources(sources, filters).slice().sort((a, b) => (b.score || 0) - (a.score || 0));
  if (!base.length) return { text: "", citations: [], sources: [], cited: [] };
  // في الوضع التجريبي بنلفّ ترتيب السجلات مع كل سؤال في المحادثة عشان كل دور يبان مختلف
  const off = history && history.length ? (history.length * 2) % base.length : 0;
  const all = base.slice(off).concat(base.slice(0, off));
  const list = all.slice(0, 6);

  const n = new Map(all.map((s, i) => [s.id, i + 1]));
  const citations = list.map((s) => ({ n: n.get(s.id), record_id: s.id, quote: s.quote || "" }));
  const ar = list.filter((s) => s.lang === "ar");
  const en = list.filter((s) => s.lang !== "ar");

  const paras = [];
  const lead = history && history.length ? "وبناءً على ما سبق، " : "";
  const cite = (s) => ` [${n.get(s.id)}]`;
  const sent = (s) => (s.finding || "").trim() + cite(s);

  if (ar.length) {
    const chunk = ar.slice(0, 3).map(sent);
    paras.push(lead + chunk.join(" "));
  }
  if (en.length) {
    const chunk = en.slice(0, 2).map(sent);
    paras.push("وفي الأدبيات الإنجليزية: " + chunk.join(" "));
  }
  const rest = ar.slice(3).concat(en.slice(2));
  if (rest.length) paras.push(rest.map(sent).join(" "));

  const anchorA = list[0];
  const anchorB = list[Math.min(2, list.length - 1)];
  const tail = DEMO.caveat + cite(list[list.length - 1] || anchorA);
  const close = DEMO.summary + cite(anchorA) + (anchorB !== anchorA ? cite(anchorB) : "");
  paras.push(tail + " " + close);

  return { text: paras.join("\n\n"), citations, sources: all, cited: list };
}

/* يوزّع النص على أحداث delta بمقاطع كلمات، ويبعت حدث citation أول ما تظهر علامته. */
export function buildDemoEvents({ question, sources, filters, history }) {
  const { text, citations, sources: all, cited } = composeDemoAnswer({ sources, filters, history });
  const events = [];
  events.push({ type: "sources", items: all, _delay: 320 });
  if (!text) {
    events.push({ type: "done", total_sources: 0, _delay: 80 });
    return events;
  }
  const sent = new Set();
  const tokens = text.match(/\S+\s*/g) || [];
  let buf = "";
  let batch = 0;
  for (let i = 0; i < tokens.length; i++) {
    buf += tokens[i];
    for (const c of citations) {
      if (!sent.has(c.n) && buf.includes(`[${c.n}]`)) {
        sent.add(c.n);
        events.push({ type: "citation", n: c.n, record_id: c.record_id, quote: c.quote, _delay: 10 });
      }
    }
    if (buf.length > 14 || i === tokens.length - 1) {
      events.push({ type: "delta", text: buf, _delay: 26 });
      buf = "";
      batch++;
    }
  }
  events.push({ type: "done", total_sources: cited.length, _delay: 120 });
  return events;
}
