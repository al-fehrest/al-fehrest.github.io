/* تصدير المراجع: APA 7 / MLA 9 / Chicago 17 / RIS / CSV / نص. */

const isArticle = (s) => s.lang === "en" || !s.degree;
const kind = (s) => (isArticle(s) ? "مقالة محكّمة" : s.degree || "رسالة جامعية");
const yr = (s) => (s.year ? String(s.year) : "د.ت.");
const who = (s) => (s.author || "").trim().replace(/[.،]\s*$/, "");
const link = (s) => s.record_url || s.file_url || "";

export function citeApa(s) {
  const a = who(s);
  const head = a ? `${a}. (${yr(s)}). ` : `(${yr(s)}). `;
  const tail = isArticle(s)
    ? `${s.university ? s.university + ". " : ""}${link(s)}`
    : `[رسالة ${s.degree || "جامعية"}، ${s.university || ""}]. ${link(s)}`;
  return (head + s.title + (isArticle(s) ? ". " : " ") + tail).replace(/\s+/g, " ").trim();
}

export function citeMla(s) {
  const a = who(s) ? who(s) + ". " : "";
  const tail = isArticle(s)
    ? `${s.university || ""}، ${yr(s)}. ${link(s)}`
    : `${yr(s)}. رسالة ${s.degree || "جامعية"}، ${s.university || ""}. ${link(s)}`;
  return `${a}"${s.title}." ${tail}`.replace(/\s+/g, " ").trim();
}

export function citeChicago(s) {
  const a = who(s) ? who(s) + ". " : "";
  const tail = isArticle(s)
    ? `${s.university || ""}، ${yr(s)}. ${link(s)}`
    : `رسالة ${s.degree || "جامعية"}، ${s.university || ""}، ${yr(s)}. ${link(s)}`;
  return `${a}"${s.title}." ${tail}`.replace(/\s+/g, " ").trim();
}

export function toRis(list) {
  return list.map((s) => {
    const rows = [
      ["TY", isArticle(s) ? "JOUR" : "THES"],
      ["TI", s.title],
      ["T2", s.title_en && s.title_en !== s.title ? s.title_en : ""],
      ["AU", who(s)],
      ["PY", s.year ? String(s.year) : ""],
      ["PB", s.university || ""],
      ["M3", isArticle(s) ? "" : kind(s)],
      ["LA", s.lang === "en" ? "eng" : "ara"],
      ["UR", link(s)],
      ["ER", ""]
    ];
    return rows.filter(([, v]) => v).map(([k, v]) => `${k}  - ${v}`).join("\r\n");
  }).join("\r\n\r\n") + "\r\n";
}

const csvCell = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;

export function toCsv(list) {
  const head = ["id", "title", "title_en", "author", "year", "degree", "university", "lang", "record_url", "file_url"];
  const rows = list.map((s) => [s.id, s.title, s.title_en, who(s), s.year, s.degree, s.university, s.lang, s.record_url, s.file_url].map(csvCell).join(","));
  return "\uFEFF" + [head.join(","), ...rows].join("\r\n") + "\r\n";
}

export function toTxt(list, fmt) {
  const f = { apa: citeApa, mla: citeMla, chicago: citeChicago }[fmt] || citeApa;
  return list.map((s, i) => `${i + 1}. ${f(s)}`).join("\n\n") + "\n";
}

export function build(list, fmt) {
  const stamp = new Date().toISOString().slice(0, 10);
  if (fmt === "ris") return { name: `kashshaf-${stamp}.ris`, mime: "application/x-research-info-systems", text: toRis(list) };
  if (fmt === "csv") return { name: `kashshaf-${stamp}.csv`, mime: "text/csv;charset=utf-8", text: toCsv(list) };
  return { name: `kashshaf-${fmt}-${stamp}.txt`, mime: "text/plain;charset=utf-8", text: toTxt(list, fmt) };
}

export function download(list, fmt) {
  const { name, mime, text } = build(list, fmt);
  const blob = new Blob([text], { type: mime + ";charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { name, count: list.length };
}
