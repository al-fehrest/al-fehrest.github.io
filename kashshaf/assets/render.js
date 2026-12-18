/* تحويل نص الإجابة لـHTML آمن + شرائح استشهاد قابلة للنقر. */
export function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function fmtNum(x) {
  return String(x == null ? "" : x);
}

export function inline(text) {
  let h = esc(text);
  h = h.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  h = h.replace(/\[(\d{1,2})\]/g, (m, d) => `<button class="cite" type="button" data-n="${d}" aria-label="الاستشهاد ${d}">${fmtNum(d)}</button>`);
  return h;
}

export function renderAnswer(text) {
  const blocks = String(text || "").split(/\n{2,}/).filter((b) => b.trim());
  return blocks.map((b) => {
    const lines = b.split("\n").filter(Boolean);
    const isList = lines.length > 1 && lines.every((l) => /^\s*[-•]\s+/.test(l));
    if (isList) return "<ul>" + lines.map((l) => `<li>${inline(l.replace(/^\s*[-•]\s+/, ""))}</li>`).join("") + "</ul>";
    return `<p>${inline(b)}</p>`;
  }).join("");
}

export function highlight(text, quote) {
  const t = esc(text || "");
  if (!quote) return t;
  const q = esc(quote);
  const i = t.indexOf(q);
  if (i < 0) return t;
  return t.slice(0, i) + "<mark>" + q + "</mark>" + t.slice(i + q.length);
}

export function hasQuote(text, quote) {
  if (!quote) return false;
  return esc(text || "").includes(esc(quote));
}
