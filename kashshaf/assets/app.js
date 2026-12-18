/* الكشاف — منطق الواجهة: محادثة متسلسلة، مصادر لكل سؤال، استشهادات قابلة للنقر. */
import { CONFIG, MODE } from "./config.js?v=20261219d";
import { askApi, playFixture } from "./api.js?v=20261219d";
import { buildDemoEvents } from "./answer.js?v=20261219d";
import { DEMO } from "./fixture.js?v=20261219d";
import { esc, fmtNum, renderAnswer, highlight, hasQuote } from "./render.js?v=20261219d";
import * as X from "./export.js?v=20261219d";
import * as Lib from "./library.js?v=20261219d";

const $ = (id) => document.getElementById(id);
const el = {
  askZone: $("askZone"), form: $("askForm"), q: $("q"), send: $("sendBtn"),
  result: $("result"), thread: $("thread"), threadTitle: $("threadTitle"),
  follow: $("followForm"), fq: $("fq"),
  activeFilters: $("activeFilters"), filtCount: $("filtCount"),
  filtersDlg: $("filtersDlg"), sourceDlg: $("sourceDlg"), exportDlg: $("exportDlg"),
  libraryDlg: $("libraryDlg"), saveDlg: $("saveDlg"), toast: $("toast"),
  libBody: $("libBody"), libCount: $("libCount"), demoFlag: $("demoFlag")
};

const K_THREAD = "kashshaf.thread.v1", K_THREADS = "kashshaf.threads.v1";
const state = {
  thread: null, active: -1, streaming: false, ctrl: null,
  filters: { lang: "all", yearFrom: "", yearTo: "", degrees: [], university: "" }
};

const uid = (p) => p + Math.random().toString(36).slice(2, 9);
const blankThread = () => ({ id: uid("t"), createdAt: Date.now(), turns: [] });
const isAr = (s) => /[\u0600-\u06FF]/.test(String(s || ""));
const qlang = (q) => (isAr(q) ? "ar" : "en");
const newTurn = (q) => ({ id: uid("u"), q, lang: qlang(q), sources: [], citations: new Map(), answer: "", shown: 0, status: "pending", error: "", meta: null });

/* ===== تخزين ===== */
function saveThread() {
  try { localStorage.setItem(K_THREAD, JSON.stringify(serialize(state.thread))); } catch {}
}
function serialize(th) {
  return { ...th, turns: th.turns.map((t) => ({ ...t, citations: [...t.citations.entries()].map(([n, c]) => ({ n, ...c })) })) };
}
function hydrate(th) {
  if (!th) return blankThread();
  th.turns = (th.turns || []).map((t) => ({ ...t, shown: (t.answer || "").length, citations: new Map((t.citations || []).map((c) => [Number(c.n), c])) }));
  return th;
}
function restoreThread() {
  try { return hydrate(JSON.parse(localStorage.getItem(K_THREAD) || "null")); } catch { return blankThread(); }
}
function archive() {
  if (!state.thread || !state.thread.turns.length) return;
  try {
    const list = JSON.parse(localStorage.getItem(K_THREADS) || "[]");
    list.unshift(serialize(state.thread));
    localStorage.setItem(K_THREADS, JSON.stringify(list.slice(0, 20)));
  } catch {}
}
function archived() {
  try { return JSON.parse(localStorage.getItem(K_THREADS) || "[]").map(hydrate); } catch { return []; }
}
function deleteArchived(id) {
  try {
    const list = JSON.parse(localStorage.getItem(K_THREADS) || "[]").filter((t) => t.id !== id);
    localStorage.setItem(K_THREADS, JSON.stringify(list));
  } catch {}
}

/* ===== أدوات ===== */
let toastTimer;
function toast(msg) {
  el.toast.textContent = msg; el.toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.toast.hidden = true; }, 2600);
}
const openDlg = (d) => { if (!d.open) d.showModal(); };
const closeDlg = (d) => { if (d.open) d.close(); };
const num = (v) => String(v).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
const lastTurn = () => state.thread.turns[state.thread.turns.length - 1];

/* نصوص الحالة بلغة السؤال: عربي لو السؤال عربي، وإنجليزي لو إنجليزي */
const T = {
  ar: {
    writing: "يكتب…", thinking: "أبحث في الفهرس عن أقرب السجلات…",
    ok: "تمت · كل جملة مربوطة بمصدر", none: "لا نتائج", stopped: "توقّف التوليد",
    errState: "تعذّر الوصول للمحرك", slow: "المحرك يستغرق وقتًا أطول من المعتاد…",
    nvState: "صفر جملة موثّقة",
    nvTitle: "لم يجد المحرك جملة موثّقة تجيب عن هذا السؤال",
    nvHint: "هذه أقرب المصادر في الفهرس. جرّب صياغة أخرى، أو أزل أحد الفلاتر، أو افتح مصدرًا من القائمة أعلاه.",
    noResTitle: "لا يوجد سجل مطابق", noResHint: "جرّب صياغة أخرى، أو أزل أحد الفلاتر.",
    errTitle: "تعذّر الوصول إلى المحرك", errHint: "حاول مرة أخرى بعد لحظات، أو أعد صياغة السؤال.",
    busyState: "المحرك مشغول", busyTitle: "خدمة توليد الإجابات مشغولة الآن",
    busyHint: "المصادر أعلاه وصلت وجاهزة. إعادة المحاولة بعد دقيقة أو دقيقتين تعمل عادة.",
    retry: "إعادة المحاولة", copyFail: "تعذّر النسخ", copied: "تم النسخ", copy: "نسخ الإجابة",
    srcHead: "المصادر:"
  },
  en: {
    writing: "Writing…", thinking: "Searching the index for the closest records…",
    ok: "Done · every sentence is tied to a source", none: "No results", stopped: "Stopped",
    errState: "Engine unreachable", slow: "The engine is taking longer than usual…",
    nvState: "0 verified sentences",
    nvTitle: "The engine found no verified sentence for this question",
    nvHint: "These are the closest records in the index. Try another wording, remove a filter, or open a source above.",
    noResTitle: "No matching record", noResHint: "Try another wording, or remove a filter.",
    errTitle: "Could not reach the engine", errHint: "Try again in a moment, or rephrase the question.",
    busyState: "Engine busy", busyTitle: "The answer service is busy right now",
    busyHint: "The sources above arrived and are ready. Retrying in a minute or two usually works.",
    retry: "Try again", copyFail: "Copy failed", copied: "Copied", copy: "Copy answer",
    srcHead: "Sources:"
  }
};

/* نص الخطأ بلغة السؤال، من غير رسائل المتصفح الخام */
function errText(msg, lang) {
  const m = String(msg || "");
  const en = lang === "en";
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(m)) return en ? "Network error" : "تعذّر الاتصال بالشبكة";
  if (/HTTP\s*(\d{3})/i.test(m)) { const code = m.match(/HTTP\s*(\d{3})/i)[1];
    return en ? `Engine error (${code})` : `خطأ من المحرك (${code})`; }
  if (/abort|timeout|timed out/i.test(m)) return en ? "The request timed out" : "انتهت مهلة الطلب";
  if (/neuron|allocation|quota|capacity|rate.?limit|\b429\b|\b4006\b/i.test(m))
    return en ? "The answer service has reached its limit for now" : "خدمة التوليد بلغت حدّها مؤقتًا";
  return m;
}

/* الحالة الصادقة: المحرك رجّع مصادر لكن صفر جملة موثّقة */
function noVerified(t) {
  if (!t || t.status !== "done" || !t.sources.length) return false;
  if (t.meta && typeof t.meta.verified === "number") return t.meta.verified === 0;
  const a = (t.answer || "").trim();
  return !a || /^لا يوجد في الفهرس/.test(a);
}

function copy(text) {
  // مسار قديم للنسخ: بيشتغل على سفاري القديم وأي متصفح من غير Clipboard API
  const legacy = () => {
    const t = document.createElement("textarea");
    t.value = text;
    t.setAttribute("readonly", "");
    t.style.cssText = "position:fixed;top:0;inset-inline-start:-9999px;opacity:0;font-size:16px";
    document.body.appendChild(t);
    const sel = document.getSelection();
    const prev = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    t.select(); t.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    t.remove();
    if (prev && sel) { sel.removeAllRanges(); sel.addRange(prev); }
    return ok;
  };
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => legacy());
  }
  return Promise.resolve(legacy());
}

/* يبدّل نص الزر مؤقتًا: «تم النسخ» وبعد 1.6 ثانية يرجّع الأصل */
function flashCopied(btn, ok, S) {
  if (!btn || btn.dataset.busy) return;
  const L = S || T.ar;
  btn.dataset.busy = "1";
  const old = btn.innerHTML;
  btn.innerHTML = ok ? `<span class="cp-tick" aria-hidden="true">✓</span>${L.copied}` : L.copyFail;
  btn.classList.add(ok ? "copied" : "copy-fail");
  btn.setAttribute("aria-live", "polite");
  setTimeout(() => {
    btn.innerHTML = old;
    btn.classList.remove("copied", "copy-fail");
    delete btn.dataset.busy;
  }, 1600);
}

/* ===== الفلاتر ===== */
function activeCount() {
  const f = state.filters; let n = 0;
  if (f.lang !== "all") n++;
  if (f.yearFrom || f.yearTo) n++;
  if (f.degrees.length) n++;
  if (f.university) n++;
  return n;
}
function renderActiveFilters() {
  const f = state.filters, out = [];
  if (f.lang !== "all") out.push(["lang", f.lang === "ar" ? "عربي" : "إنجليزي"]);
  if (f.yearFrom || f.yearTo) out.push(["year", `سنة ${f.yearFrom || "…"}–${f.yearTo || "…"}`]);
  f.degrees.forEach((d) => out.push(["deg:" + d, d]));
  if (f.university) out.push(["uni", f.university]);
  el.activeFilters.innerHTML = out.map(([k, label]) =>
    `<span class="af">${esc(label)}<button type="button" data-clear="${esc(k)}" aria-label="إزالة الفلتر">×</button></span>`).join("");
  el.activeFilters.hidden = !out.length;
  el.filtCount.hidden = !activeCount();
  el.filtCount.textContent = fmtNum(activeCount());
}
function syncFilterInputs() {
  const f = state.filters;
  document.querySelectorAll("#fLang input").forEach((i) => { i.checked = i.value === f.lang; });
  $("fYearFrom").value = f.yearFrom; $("fYearTo").value = f.yearTo;
  document.querySelectorAll("#fDegree input").forEach((i) => { i.checked = f.degrees.includes(i.value); });
  $("fUni").value = f.university;
  const unis = [...new Set(lastTurn() ? lastTurn().sources.map((s) => s.university).filter(Boolean) : [])].slice(0, 40);
  $("uniList").innerHTML = unis.map((u) => `<option value="${esc(u)}">`).join("");
}
function readFilterInputs() {
  const f = state.filters;
  f.lang = document.querySelector("#fLang input:checked")?.value || "all";
  f.yearFrom = num($("fYearFrom").value).replace(/\D/g, "").slice(0, 4);
  f.yearTo = num($("fYearTo").value).replace(/\D/g, "").slice(0, 4);
  f.degrees = [...document.querySelectorAll("#fDegree input:checked")].map((i) => i.value);
  f.university = $("fUni").value.trim();
  renderActiveFilters();
}
function applyFilters() {
  readFilterInputs();
  closeDlg(el.filtersDlg);
  const t = lastTurn();
  if (t) run(t.q, { replaceLast: true });
}

/* ===== رسم المحادثة ===== */
function srcCard(t, i, n) {
  const x = t.sources[i];
  const isAr = /[\u0600-\u06FF]/.test(x.title || "");
  const author = (x.author || "").trim();
  const meta = [x.year ? fmtNum(x.year) : "", x.degree || "", x.university || ""].filter(Boolean).join(" · ");
  return `<div class="src${t.activeN === n ? " on" : ""}" role="button" tabindex="0" data-turn="${t.i}" data-n="${n}" aria-label="افتح السجل ${n}">
    <span class="src-n">${fmtNum(n)}</span>
    <div>
      <div class="src-t" dir="${isAr ? "rtl" : "ltr"}"><bdi>${esc(x.title)}</bdi></div>
      ${author ? `<div class="src-a" dir="auto"><bdi>${esc(author)}</bdi></div>` : ""}
      ${x.title_en && x.title_en !== x.title ? `<div class="src-t-en" dir="ltr">${esc(x.title_en)}</div>` : ""}
      <div class="src-m"><span dir="auto">${esc(meta)}</span><span class="pill ${x.lang === "ar" ? "ar" : "en"}">${x.lang === "ar" ? "عربي" : "إنجليزي"}</span>${x.has_file ? '<span class="pill">ملف</span>' : ""}</div>
    </div></div>`;
}

function turnHTML(t, idx) {
  const t2 = { ...t, i: idx };
  const n = t.sources.length;
  const S = T[t.lang || "ar"];
  const nv = noVerified(t);
  const stateTxt = t.status === "streaming" ? `<span>${S.writing}</span><span class="blink" aria-hidden="true"></span>`
    : t.status === "error" ? (t.errorKind === "busy" ? S.busyState : S.errState)
    : t.status === "stopped" ? S.stopped
    : nv ? S.nvState
    : n ? S.ok : S.none;
  const note = (title, hint) => `<div class="ans-note" dir="${(t.lang || "ar") === "en" ? "ltr" : "rtl"}"><h4>${title}</h4><p>${hint}</p></div>`;
  return `<article class="turn" data-i="${idx}" id="turn-${idx}">
    <div class="tq">
      <span class="tq-b" aria-hidden="true">س</span>
      <h3 dir="auto">${esc(t.q)}</h3>
      ${n ? `<span class="tq-m">${fmtNum(n)} مصدرًا</span>` : ""}
    </div>
    ${n ? `<div class="tsrc">
      <div class="tsrc-bar"><span class="tsrc-t">المصادر</span><span class="tsrc-n">${fmtNum(n)} سجلًا</span></div>
      <div class="tsrc-in">${(t.expanded ? t.sources.map((_, i) => srcCard(t2, i, i + 1)) : t.sources.slice(0, 6).map((_, i) => srcCard(t2, i, i + 1))).join("")}</div>
      ${n > 6 ? `<button class="tsrc-more" type="button" data-expand="${idx}">${t.expanded ? "أقل" : `عرض كل المصادر · ${fmtNum(n)}`}</button>` : ""}
    </div>` : ""}
    <div class="tans">
      <div class="ans-head">
        <div class="ans-title"><span class="dot" aria-hidden="true"></span><span>إجابة الكشاف</span></div>
        <div class="ans-state${t.status === "streaming" ? " live" : ""}${nv ? " nv" : ""}">${stateTxt}</div>
      </div>
      <div class="ans-body" id="ans-${idx}">${nv ? note(S.nvTitle, S.nvHint) : t.answer ? renderAnswer(t.answer) : t.status === "pending" ? `<p style="color:#7C8C85">${S.thinking}</p>` : ""}</div>
      ${t.status === "error" ? `<div class="ans-empty" dir="${(t.lang || "ar") === "en" ? "ltr" : "rtl"}"><h4>${t.errorKind === "busy" ? S.busyTitle : S.errTitle}</h4><p>${t.errorKind === "busy" ? S.busyHint : S.errHint}</p>${t.error ? `<p style="font-size:12px;color:#93A29B">${esc(errText(t.error, t.lang))}</p>` : ""}<p><button class="btn solid sm" type="button" data-retry="${idx}">${S.retry}</button></p></div>` : ""}
      ${t.status === "done" && !n ? note(S.noResTitle, S.noResHint) : ""}
      <footer class="ans-foot">
        ${t.status === "done" && !nv ? `<p>كل جملة في الإجابة مربوطة بمقتطف حرفي من سجل في الفهرس. اضغط رقم الاستشهاد تشوف السجل والمقتطف كامل. راجع السجل قبل الاقتباس.</p>` : ""}
        ${MODE === "demo" ? '<p class="ans-demo">وضع تجريبي: الإجابة مبنية على ملف نموذجي معدّ للعرض، لا على المحرك بعد. السجلات العربية من فهرس الفهرست، والمقالات الإنجليزية من OpenAlex.</p>' : ""}
      </footer>
    </div>
    <div class="tact">
      <button class="btn ghost sm cp-btn" type="button" data-copy="${idx}" aria-label="${S.copy}">${S.copy}</button>
      <button class="btn ghost sm" type="button" data-export="${idx}">تصدير مراجع</button>
      <button class="btn ghost sm" type="button" data-save="${idx}">احفظ</button>
    </div>
  </article>`;
}

function renderThread() {
  el.thread.innerHTML = state.thread.turns.map((t, i) => turnHTML(t, i)).join("");
  el.threadTitle.textContent = state.thread.turns[0]?.q || "سؤال جديد";
  saveThread();
}
function updateStream(i) {
  const box = $("ans-" + i);
  const t = state.thread.turns[i];
  if (!box || !t) return;
  const shown = Math.min(t.shown == null ? t.answer.length : t.shown, t.answer.length);
  const partial = t.answer.slice(0, shown);
  box.innerHTML = renderAnswer(partial) + (shown < t.answer.length ? '<span class="cursor" aria-hidden="true"></span>' : "");
}

let rafPending = false, lastH = 0;
function scheduleStream(i) {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    updateStream(i);
    const doc = document.documentElement;
    if (doc.scrollHeight - doc.scrollTop - doc.clientHeight < 220) {
      const box = $("ans-" + i);
      const h = box ? box.offsetHeight : 0;
      if (h > lastH) window.scrollBy(0, h - lastH);
      lastH = h;
    }
  });
}

/* ===== تطبيع سجلات المحرك + كشف تدريجي للنص ===== */
function normSource(s) {
  return {
    id: s.id,
    title: s.title || "",
    title_en: s.title_en || "",
    abstract: s.abstract || "",
    abstract_en: s.abstract_en || "",
    year: s.year || "",
    degree: s.degree || "",
    university: s.university || "",
    lang: s.lang === "en" ? "en" : "ar",
    author: s.author || "",
    has_file: Boolean(s.has_file && (s.file_url || s.url_file)),
    file_url: s.file_url || "",
    record_url: s.record_url || s.url || "",
    score: Number(s.score) || 0
  };
}
const pumps = new Map();
function pump(idx) {
  if (pumps.has(idx)) return;
  const step = () => {
    const t = state.thread.turns[idx];
    if (!t) { pumps.delete(idx); return; }
    const target = t.answer.length;
    const shown = t.shown || 0;
    if (shown >= target) { pumps.delete(idx); return; }
    t.shown = Math.min(target, shown + Math.max(8, Math.ceil((target - shown) / 6)));
    updateStream(idx);
    pumps.set(idx, requestAnimationFrame(step));
  };
  pumps.set(idx, requestAnimationFrame(step));
}

/* ===== تشغيل سؤال ===== */
async function run(q, { replaceLast = false } = {}) {
  const question = String(q || "").trim();
  if (!question) return;
  if (!state.thread) state.thread = blankThread();
  if (state.ctrl) state.ctrl.abort();
  const ctrl = new AbortController();
  state.ctrl = ctrl;

  const hist = state.thread.turns.slice(0, replaceLast ? -1 : state.thread.turns.length)
    .slice(-3).map((t) => ({ q: t.q, a: t.answer }));

  if (replaceLast && state.thread.turns.length) state.thread.turns.pop();
  const turn = newTurn(question);
  state.thread.turns.push(turn);
  const idx = state.thread.turns.length - 1;
  state.active = idx;

  el.askZone.hidden = true;
  el.result.hidden = false;
  el.fq.value = ""; el.fq.style.height = "auto";
  lastH = 0;
  renderThread();
  const slowTimer = setTimeout(() => {
    const node = $("turn-" + idx);
    if (!node || !state.thread.turns[idx] || state.thread.turns[idx].sources.length) return;
    const st = node.querySelector(".ans-state");
    if (st) st.innerHTML = `<span>${T[turn.lang || "ar"].slow}</span>`;
  }, 8000);
  turn.status = "streaming";
  const node = $("turn-" + idx);
  if (node) node.scrollIntoView({ block: "start", behavior: "smooth" });
  history.replaceState(null, "", "?q=" + encodeURIComponent(state.thread.turns[0].q).slice(0, 200));

  const onEvent = (ev) => {
    if (ctrl.signal.aborted) return;
    if (ev.type === "sources") {
      turn.sources = (ev.items || []).map(normSource);
      turn.status = "streaming";
      renderThread();
      updateStream(idx);
    } else if (ev.type === "delta") {
      turn.answer += ev.text || "";
      pump(idx);
    } else if (ev.type === "citation") {
      turn.citations.set(Number(ev.n), { record_id: ev.record_id, quote: ev.quote || "" });
      if (state.active === idx && el.sourceDlg.open) renderSource();
    } else if (ev.type === "done") {
      if (ev.error) {
        /* المحرك بلّغ عن فشل التوليد: الحالة خطأ، ونص الخطأ مش إجابة */
        turn.status = "error";
        turn.error = String(ev.error);
        turn.errorKind = /neuron|allocat|quota|capacity|rate.?limit|\b429\b|\b4006\b/i.test(turn.error) ? "busy" : "";
        turn.answer = "";
        turn.shown = 0;
        turn.meta = { verified: 0, dropped: 0, total: turn.sources.length };
        return;
      }
      turn.status = "done";
      turn.meta = { verified: typeof ev.verified === "number" ? ev.verified : null,
                    dropped: typeof ev.dropped === "number" ? ev.dropped : null,
                    total: typeof ev.total_sources === "number" ? ev.total_sources : null };
    }
  };

  try {
    if (MODE === "api") {
      await askApi({
        q: question,
        lang: state.filters.lang === "all" ? "auto" : state.filters.lang,
        filters: state.filters, history: hist,
        signal: ctrl.signal, onEvent
      });
    } else {
      const events = buildDemoEvents({ question, sources: DEMO.sources, filters: state.filters, history: hist });
      await playFixture(events, { signal: ctrl.signal, onEvent });
    }
    /* لو المحرك بلّغ عن خطأ في done، منقلبش الحالة لـ"تمت" بعد ما التدفّق يخلص */
    if (!ctrl.signal.aborted && turn.status !== "error") { turn.status = "done"; turn.shown = turn.answer.length; }
  } catch (e) {
    turn.status = ctrl.signal.aborted ? "stopped" : "error";
    turn.error = e.message || "";
  }
  clearTimeout(slowTimer);
  state.streaming = false;
  renderThread();
  const node2 = $("turn-" + idx);
  if (node2) node2.scrollIntoView({ block: "start", behavior: "smooth" });
  saveThread();
}

/* ===== درج السجل ===== */
let drawerTurn = -1, drawerN = 1;
function openSource(ti, n) {
  drawerTurn = ti; drawerN = n; state.active = ti;
  renderSource(); openDlg(el.sourceDlg);
  document.querySelectorAll(".cite").forEach((b) => {
    const turn = b.closest(".turn");
    b.classList.toggle("active", Number(turn?.dataset.i) === ti && Number(b.dataset.n) === n);
  });
}
function renderSource() {
  const t = state.thread.turns[drawerTurn];
  if (!t) return;
  const c = t.citations.get(drawerN);
  const s = (c && t.sources.find((x) => x.id === c.record_id)) || t.sources[drawerN - 1];
  if (!s) return;
  const quote = c?.quote || s.quote || "";
  $("srcBadge").textContent = fmtNum(drawerN);
  const tags = [s.year ? fmtNum(s.year) : "", s.degree || "", s.university || "", s.lang === "ar" ? "عربي" : "إنجليزي"].filter(Boolean);
  const abs = s.abstract || "", absEn = s.abstract_en || "";
  const qFound = quote && abs && hasQuote(abs, quote);
  const qFoundEn = quote && absEn && hasQuote(absEn, quote);
  const noAbs = !abs && !absEn;
  const quoteHtml = quote ? `
    <div class="quote-block${noAbs || qFound || qFoundEn ? "" : " quote-missing"}">
      <div class="quote-label">${!abs && !absEn ? "المقتطف من السجل" : qFound || qFoundEn ? "المقتطف الحرفي الذي بُنيت عليه الجملة" : "المقتطف غير مطابق حرفيًا لمستخلص السجل"}</div>
      <div class="quote-text${/[\u0600-\u06FF]/.test(quote) ? "" : " ltr"}">${esc(quote)}</div>
    </div>` : "";
  const meta = [
    ["الباحث", (s.author || "").trim() || "—"],
    ["السنة", s.year ? fmtNum(s.year) : "—"],
    ["الدرجة", s.degree || (s.lang === "en" ? "مقالة محكّمة" : "—")],
    ["الجامعة", s.university || "—"],
    ["اللغة", s.lang === "ar" ? "عربي" : "إنجليزي"]
  ];
  el.sourceDlg.querySelector(".drawer-body").innerHTML = `
    <h2 class="src-h" id="srcTitle" dir="auto">${esc(s.title)}</h2>
    ${s.title_en && s.title_en !== s.title ? `<div class="src-hen">${esc(s.title_en)}</div>` : ""}
    <div class="src-tags">${tags.map((x) => `<span class="tag">${esc(x)}</span>`).join("")}</div>
    ${quoteHtml}
    ${abs ? `<div class="sec-t">المستخلص</div><div class="abs">${highlight(abs, qFound ? quote : "")}</div>` : ""}
    ${absEn ? `<div class="abs-en">${esc(absEn)}</div>` : ""}
    <div class="sec-t">بيانات السجل</div>
    <dl class="meta-grid">${meta.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  const foot = [];
  if (s.record_url) foot.push(`<a class="btn solid sm" href="${esc(s.record_url)}" target="_blank" rel="noopener">افتح السجل</a>`);
  if (s.has_file && s.file_url) foot.push(`<a class="btn ghost sm" href="${esc(s.file_url)}" target="_blank" rel="noopener">الملف الكامل</a>`);
  foot.push(`<button class="btn ghost sm" type="button" id="copyRef">انسخ المرجع (APA)</button>`);
  foot.push(`<button class="btn ghost sm" type="button" id="saveOne">احفظ</button>`);
  el.sourceDlg.querySelector(".drawer-foot").innerHTML = foot.join("");
  $("copyRef").onclick = () => copy(X.citeApa(s)).then(() => toast("تم نسخ المرجع"));
  $("saveOne").onclick = () => openSaveDialog(drawerTurn);
}

/* ===== التصدير ===== */
let exportTurn = -1;
function openExport(ti) {
  const t = state.thread.turns[ti ?? state.active];
  if (!t || !t.sources.length) return toast("لا توجد مصادر للتصدير");
  exportTurn = ti ?? state.active;
  el.exportDlg.querySelector("#exportNote").innerHTML =
    `سيُصدَّر كل مصادر هذا السؤال (<b>${fmtNum(t.sources.length)}</b>) بالصيغة التي تختارها.`;
  openDlg(el.exportDlg);
}
el.exportDlg.addEventListener("click", (e) => {
  const b = e.target.closest("[data-format]");
  if (!b) return;
  const t = state.thread.turns[exportTurn];
  if (!t) return;
  const r = X.download(t.sources, b.dataset.format);
  closeDlg(el.exportDlg);
  toast(`صُدِّر ${fmtNum(r.count)} مرجعًا · ${r.name}`);
});

/* ===== المكتبة ===== */
let libState = Lib.load();
function refreshLibBadge() {
  const n = Lib.count(libState) + archived().length;
  el.libCount.hidden = !n;
  el.libCount.textContent = fmtNum(n);
}
function renderLib() {
  const threads = archived();
  const cols = libState.collections;
  el.libBody.innerHTML = `
    <section class="col">
      <div class="col-h"><h4>المحادثات</h4><span class="col-n">${fmtNum(threads.length)} محادثة</span></div>
      ${threads.length ? threads.map((t) => `
        <div class="thr-item">
          <div style="flex:1;min-width:0">
            <h5 data-thread="${esc(t.id)}" tabindex="0" dir="auto">${esc(t.turns[0]?.q || "محادثة")}</h5>
            <div class="thr-m">${fmtNum(t.turns.length)} سؤال · ${new Date(t.createdAt).toLocaleDateString("ar-EG-u-nu-latn")}</div>
          </div>
          <button class="mini" type="button" data-delthread="${esc(t.id)}" aria-label="امسح">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13"/></svg>
          </button>
        </div>`).join("") : `<div class="lib-empty">مفيش محادثات محفوظة بعد. كل محادثة تتحفظ هنا أول ما تبدأ غيرها.</div>`}
    </section>
    ${cols.map((c) => `
    <section class="col" data-col="${esc(c.id)}">
      <div class="col-h"><h4>${esc(c.name)}</h4><span class="col-n">${fmtNum(c.items.length)} محفوظ</span>
        ${cols.length > 1 ? `<button class="mini" type="button" data-delcol="${esc(c.id)}" aria-label="امسح المجموعة"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13"/></svg></button>` : ""}
      </div>
      ${c.items.length ? c.items.map((it) => `
        <div class="col-item">
          <div class="col-item-t">
            <h5 data-open="${esc(it.id)}" data-incol="${esc(c.id)}" tabindex="0">${esc(it.title)}</h5>
            <div class="col-item-m">${new Date(it.createdAt).toLocaleDateString("ar-EG-u-nu-latn")} · ${fmtNum(it.sources.length)} مصدر</div>
          </div>
          <button class="mini" type="button" data-delitem="${esc(it.id)}" data-incol="${esc(c.id)}" aria-label="امسح"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13"/></svg></button>
        </div>`).join("") : `<div class="lib-empty">لا توجد محفوظات في هذه المجموعة بعد.<br>اسأل سؤالًا ثم اضغط «احفظ».</div>`}
    </section>`).join("")}`;
  refreshLibBadge();
}

function openSaveDialog(ti) {
  const t = state.thread.turns[ti ?? state.active];
  if (!t) return;
  const sel = $("saveCollection");
  sel.innerHTML = libState.collections.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
  $("saveTitle").value = t.q.slice(0, 110);
  el.saveDlg.dataset.turn = String(ti ?? state.active);
  openDlg(el.saveDlg);
}

/* ===== الأحداث ===== */
const MAXQ = 500;
function bindCounter(input, out) {
  const upd = () => {
    const n = input.value.length;
    out.textContent = `${n} / ${MAXQ}`;
    out.hidden = n === 0;
    out.classList.toggle("warn", n >= MAXQ * 0.9 && n < MAXQ);
    out.classList.toggle("full", n >= MAXQ);
  };
  input.addEventListener("input", upd);
  input.addEventListener("paste", () => setTimeout(upd, 0));
  upd();
}
function autosize(node) {
  node.style.height = "auto";
  node.style.height = Math.min(node.scrollHeight, 200) + "px";
}
el.q.addEventListener("input", () => autosize(el.q));
el.fq.addEventListener("input", () => autosize(el.fq));
bindCounter(el.q, $("qCount"));
bindCounter(el.fq, $("fqCount"));
[el.q, el.fq].forEach((node) => node.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); node.form.requestSubmit(); }
}));
el.form.addEventListener("submit", (e) => { e.preventDefault(); const q = el.q.value.trim(); if (q) { state.thread = blankThread(); run(q); } });
el.follow.addEventListener("submit", (e) => { e.preventDefault(); const q = el.fq.value.trim(); if (q) run(q); });
document.querySelectorAll("[data-example]").forEach((b) => b.addEventListener("click", () => {
  el.q.value = b.dataset.example; autosize(el.q);
  state.thread = blankThread(); run(b.dataset.example);
}));

const openFilters = () => { syncFilterInputs(); openDlg(el.filtersDlg); };
$("openFilters").addEventListener("click", openFilters);
$("qFilters").addEventListener("click", openFilters);
$("applyFilters").addEventListener("click", applyFilters);
$("clearFilters").addEventListener("click", () => {
  state.filters = { lang: "all", yearFrom: "", yearTo: "", degrees: [], university: "" };
  syncFilterInputs(); renderActiveFilters(); closeDlg(el.filtersDlg);
  const t = lastTurn(); if (t) run(t.q, { replaceLast: true });
});
el.activeFilters.addEventListener("click", (e) => {
  const b = e.target.closest("[data-clear]"); if (!b) return;
  const k = b.dataset.clear;
  if (k === "lang") state.filters.lang = "all";
  else if (k === "year") { state.filters.yearFrom = ""; state.filters.yearTo = ""; }
  else if (k === "uni") state.filters.university = "";
  else if (k.startsWith("deg:")) state.filters.degrees = state.filters.degrees.filter((d) => d !== k.slice(4));
  renderActiveFilters();
  const t = lastTurn(); if (t) run(t.q, { replaceLast: true });
});

el.thread.addEventListener("click", (e) => {
  const cite = e.target.closest(".cite");
  if (cite) { const turn = cite.closest(".turn"); openSource(Number(turn.dataset.i), Number(cite.dataset.n)); return; }
  const card = e.target.closest(".src[data-n]");
  if (card) { openSource(Number(card.dataset.turn), Number(card.dataset.n)); return; }
  const exp = e.target.closest("[data-expand]");
  if (exp) {
    const t = state.thread.turns[Number(exp.dataset.expand)];
    if (t) { t.expanded = !t.expanded; renderThread(); }
    return;
  }
  const all = e.target.closest("[data-all]");
  if (all) { openSource(Number(all.dataset.all), 1); return; }
  const cp = e.target.closest("[data-copy]");
  if (cp) {
    const t = state.thread.turns[Number(cp.dataset.copy)];
    if (!t) return;
    const S2 = T[t.lang || "ar"];
    const refs = t.sources.map((s, i) => `[${i + 1}] ${X.citeApa(s)}`).join("\n");
    const nv2 = noVerified(t);
    const body = nv2 ? `${S2.nvTitle}.\n${S2.nvHint}` : t.answer.trim();
    const txt = (body || (t.lang === "en" ? "No answer yet." : "لم تصل إجابة بعد.")) + (refs ? `\n\n${S2.srcHead}\n` + refs : "");
    copy(txt).then((ok) => flashCopied(cp, ok !== false, S2));
    return;
  }
  const ex = e.target.closest("[data-export]");
  if (ex) { openExport(Number(ex.dataset.export)); return; }
  const rt = e.target.closest("[data-retry]");
  if (rt) { run(state.thread.turns[Number(rt.dataset.retry)].q, { replaceLast: true }); return; }
  const sv = e.target.closest("[data-save]");
  if (sv) { openSaveDialog(Number(sv.dataset.save)); return; }
});
el.thread.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const card = e.target.closest(".src[data-n]");
  if (card) { e.preventDefault(); openSource(Number(card.dataset.turn), Number(card.dataset.n)); }
});
$("closeSource").addEventListener("click", () => closeDlg(el.sourceDlg));

$("newAsk").addEventListener("click", () => {
  if (state.ctrl) state.ctrl.abort();
  archive();
  state.thread = blankThread();
  localStorage.removeItem(K_THREAD);
  el.result.hidden = true; el.askZone.hidden = false;
  el.q.value = ""; autosize(el.q);
  history.replaceState(null, "", location.pathname);
  el.q.focus();
});
$("openExport").addEventListener("click", () => openExport(state.active));
$("closeExport").addEventListener("click", () => closeDlg(el.exportDlg));
$("saveThread").addEventListener("click", () => openSaveDialog(state.active));

el.saveDlg.addEventListener("close", () => {
  if (el.saveDlg.returnValue !== "ok") return;
  const t = state.thread.turns[Number(el.saveDlg.dataset.turn)];
  if (!t) return;
  const item = Lib.addItem(libState, {
    collectionId: $("saveCollection").value,
    title: $("saveTitle").value.trim() || t.q.slice(0, 80),
    question: t.q, answerText: t.answer, sources: t.sources, mode: MODE
  });
  item.citations = [...t.citations.entries()].map(([n, c]) => ({ n, ...c }));
  Lib.save(libState);
  refreshLibBadge();
  toast("حُفظ في المكتبة");
});

$("openLibrary").addEventListener("click", () => { renderLib(); openDlg(el.libraryDlg); });
$("closeLibrary").addEventListener("click", () => closeDlg(el.libraryDlg));
$("newCollection").addEventListener("click", () => {
  const bar = document.querySelector(".lib-bar");
  if (bar.querySelector(".newcol-input")) return;
  const wrap = document.createElement("span");
  wrap.className = "newcol-input";
  wrap.style.cssText = "display:flex;gap:6px;align-items:center";
  wrap.innerHTML = '<input class="text-in" type="text" placeholder="اسم المجموعة" style="width:150px;padding:6px 9px;font-size:12px"><button class="btn solid sm" type="button">أضف</button>';
  bar.appendChild(wrap);
  const input = wrap.querySelector("input"); input.focus();
  const commit = () => { const name = input.value.trim(); if (name) { Lib.addCollection(libState, name); renderLib(); toast("أُنشئت مجموعة " + name); } wrap.remove(); };
  wrap.querySelector("button").onclick = commit;
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } });
});
el.libBody.addEventListener("click", (e) => {
  const del = e.target.closest("[data-delitem]");
  if (del) { Lib.removeItem(libState, del.dataset.incol, del.dataset.delitem); renderLib(); return; }
  const delCol = e.target.closest("[data-delcol]");
  if (delCol) { Lib.removeCollection(libState, delCol.dataset.delcol); renderLib(); return; }
  const delTh = e.target.closest("[data-delthread]");
  if (delTh) { deleteArchived(delTh.dataset.delthread); renderLib(); return; }
  const opTh = e.target.closest("[data-thread]");
  if (opTh) {
    const th = archived().find((t) => t.id === opTh.dataset.thread);
    if (th) { archive(); state.thread = th; state.active = th.turns.length - 1; el.askZone.hidden = true; el.result.hidden = false; renderThread(); closeDlg(el.libraryDlg); window.scrollTo(0, 0); }
    return;
  }
  const open = e.target.closest("[data-open]");
  if (open) {
    const col = libState.collections.find((c) => c.id === open.dataset.incol);
    const item = col && col.items.find((i) => i.id === open.dataset.open);
    if (item) {
      state.thread = { id: uid("t"), createdAt: Date.now(), turns: [{ id: uid("u"), q: item.question, sources: item.sources, citations: new Map((item.citations || []).map((c) => [Number(c.n), c])), answer: item.answerText, status: "done", error: "" }] };
      state.active = 0;
      el.askZone.hidden = true; el.result.hidden = false;
      renderThread(); closeDlg(el.libraryDlg); window.scrollTo(0, 0);
      toast("فُتح المحفوظ");
    }
  }
});
[el.filtersDlg, el.sourceDlg, el.exportDlg, el.libraryDlg].forEach((d) => d.addEventListener("click", (e) => { if (e.target === d) d.close(); }));
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
    e.preventDefault();
    if (!el.result.hidden) { $("newAsk").click(); }
    el.q.focus();
  }
});

window.addEventListener("error", (e) => {
  const msg = String(e.message || "");
  if (!msg) return;
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;inset-inline:12px;bottom:12px;z-index:99;background:#5B1E12;color:#fff;padding:10px 14px;border-radius:10px;font:13px/1.6 sans-serif";
  box.textContent = (state.thread && state.thread.turns[0] && state.thread.turns[0].lang === "en" ? "Interface error: " : "خطأ في الواجهة: ") + msg;
  document.body.appendChild(box);
});

/* ===== بداية ===== */
if (MODE === "demo") el.demoFlag.hidden = false;
refreshLibBadge(); autosize(el.q); autosize(el.fq);
const q0 = new URLSearchParams(location.search).get("q");
const restored = restoreThread();
if (q0 && (!restored.turns.length || restored.turns[0].q !== q0)) {
  state.thread = blankThread(); el.q.value = q0; autosize(el.q); run(q0);
} else if (restored.turns.length) {
  state.thread = restored; state.active = restored.turns.length - 1;
  el.askZone.hidden = true; el.result.hidden = false;
  renderThread();
} else { state.thread = restored; }
