// عدّ نتائج كلمة بحث في العائلات التانية — بيشتغل وقت الصفر بس.
import { tokenize, norm, shardFile, variants, keyFor, bookGroupKey } from './text.js?v=0db7e756c7';
import { loadJSON } from './gz.js';

const FAM = [
  { key: 'books', url: 'books.html', title: 'الكتب', base: 'data/books/ix/', splitUrl: 'data/books/ix/manifest.json', kind: 'arr', forms: ['كتاب واحد', 'كتابان', 'كتب', 'كتاب'] },
  { key: 'theses', url: 'theses.html', title: 'الرسائل العلمية', base: 'search/idx/', splitUrl: 'search/manifest.json', kind: 'dict', forms: ['رسالة علمية واحدة', 'رسالتان علميتان', 'رسائل علمية', 'رسالة علمية'] },
  { key: 'articles', url: 'articles.html', title: 'المقالات العلمية', base: 'data/art/ix/', splitUrl: 'data/art/manifest.json', kind: 'arr', forms: ['مقال واحد', 'مقالان', 'مقالات', 'مقال'] },
  { key: 'magazines', url: 'magazines.html', title: 'المجلات العلمية', base: null, kind: 'mag', forms: ['مجلة واحدة', 'مجلتان', 'مجلات', 'مجلة'] },
  { key: 'patents', url: 'patents.html', title: 'براءات الاختراع', base: 'data/patents/ix/', splitUrl: 'data/patents/ix/manifest.json', kind: 'arr', forms: ['براءة واحدة', 'براءتان', 'براءات', 'براءة'] },
];

let journalsP = null;

function shardKeyOf(tok) {
  return shardFile([...tok].slice(0, 2).join(''));
}

const WORKS_V = 'a2464716';
const SPLITS = new Map();
async function splitFor(url) {
  if (SPLITS.has(url)) return SPLITS.get(url);
  let sp = [];
  try {
    const m = await loadJSON(url);
    sp = (m && Array.isArray(m.split)) ? m.split : [];
  } catch (e) { sp = []; }
  SPLITS.set(url, sp);
  return sp;
}

// اتحاد postings لكل بدائل التوكن (ال، وال، بال… + اللواحق)، كل بديل من شظيته
async function postingsUnion(f, split, tok, relax) {
  const set = new Set();
  for (const v of variants(tok)) {
    const k = keyFor(v, split);
    const d = await loadJSON(f.base + shardFile(k) + '.json');
    if (!d) continue;
    let post = d[v];
    if (!post && relax) {
      const parts = [];
      for (const kk in d) if (kk.startsWith(v)) parts.push(d[kk]);
      if (parts.length) post = [].concat(...parts);
    }
    if (!post) continue;
    if (Array.isArray(post)) { for (const p of post) set.add(p[0] + ':' + p[1]); }
    else { for (const kk of Object.keys(post)) set.add(kk); }
  }
  return set;
}

async function refsFam(f, toks, relax) {
  const split = await splitFor(f.splitUrl);
  const sets = [];
  for (const t of toks) {
    const st = await postingsUnion(f, split, t, relax);
    if (!st.size) return [];
    sets.push(st);
  }
  sets.sort((a, b) => a.size - b.size);
  let res = sets[0];
  for (let i = 1; i < sets.length; i++) {
    res = new Set([...res].filter(x => sets[i].has(x)));
    if (!res.size) return [];
  }
  return [...res];
}

// سلم المطابقة نفسه اللي في الصفحات: كلمة كاملة → بادئة كلمة → أي كلمة
async function refsLadder(f, toks) {
  let refs = await refsFam(f, toks, false);
  if (!refs.length) refs = await refsFam(f, toks, true);
  if (!refs.length && toks.length > 1) {
    const all = new Set();
    for (const t of toks) { for (const r of await refsFam(f, [t], true)) all.add(r); }
    refs = [...all];
  }
  return refs;
}

async function countFam(f, toks) {
  return (await refsLadder(f, toks)).length;
}

// كتب: نجمّع النسخ في أعمال بفهرس جاهز وقت البناء (data/books/work/<shard>.json)
async function booksCounts(f, toks, q) {
  let refs = await refsLadder(f, toks);
  if (!refs.length && q) {
    try {
      await loadFacets();
      const fc = detect(q);
      if (fc) {
        for (const t of (fc.terms || []).slice(0, 8)) {
          refs = await refsFam(f, tokenize(t));
          if (refs.length) break;
        }
      }
    } catch (e) {}
  }
  if (!refs.length) return { n: 0, copies: 0 };
  const byShard = new Map();
  for (const ref of refs) {
    const i = ref.lastIndexOf(':');
    const sh = ref.slice(0, i), idx = parseInt(ref.slice(i + 1), 10);
    if (!byShard.has(sh)) byShard.set(sh, []);
    byShard.get(sh).push(idx);
  }
  const works = new Set();
  for (const [sh, idxs] of byShard) {
    const map = await loadJSON('data/books/work/' + sh + '.json', WORKS_V);
    if (!Array.isArray(map)) continue;
    for (const i of idxs) {
      if (map[i] == null) continue;
      works.add(map[i]);
    }
  }
  return { n: works.size, copies: refs.length };
}

async function countMagazines(toks) {
  if (!journalsP) journalsP = loadJSON('data/art/journals.json');
  const list = await journalsP;
  if (!Array.isArray(list)) return 0;
  const perTok = toks.map(t => variants(t).map(v => norm(v)).filter(Boolean));
  let n = 0;
  for (const row of list) {
    const name = norm(row[0] || '');
    if (perTok.every(vs => vs.some(v => name.includes(v)))) n++;
  }
  return n;
}

export async function countsFor(q, exclude) {
  const toks = [...new Set(tokenize(q))].filter(Boolean);
  if (!toks.length) return [];
  const out = [];
  await Promise.all(FAM.map(async f => {
    if (f.key === exclude) return;
    let n = 0;
    try {
      if (f.kind === 'mag') n = await countMagazines(toks);
      else if (f.key === 'books') { n = (await booksCounts(f, toks, q)).n; }
      else n = await countFam(f, toks);
    } catch (e) { n = 0; }
    if (n > 0) out.push({ ...f, n });
  }));
  return out.sort((a, b) => b.n - a.n);
}

export function phrase(n, forms) {
  if (n === 1) return forms[0];
  if (n === 2) return forms[1];
  const w = n >= 3 && n <= 10 ? forms[2] : forms[3];
  return n.toLocaleString('en-US') + ' ' + w;
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

let savedHint = null;

function slot() {
  const inHero = document.querySelector('.hero .search-hint');
  if (inHero) return inHero;
  let el = document.getElementById('xfam-hint');
  if (el) return el;
  const top = document.querySelector('.result-top');
  if (!top || !top.parentElement) return null;
  el = document.createElement('p');
  el.id = 'xfam-hint';
  el.className = 'search-hint';
  top.insertAdjacentElement('afterend', el);
  return el;
}

export function clearHint() {
  const el = slot();
  if (el && savedHint !== null) {
    el.innerHTML = savedHint;
    el.classList.remove('xfam-hint');
    savedHint = null;
  }
}

// q: كلمة البحث، exclude: العائلة الحالية (أو null للرئيسية)
export async function showZeroHint(q, exclude) {
  const el = slot();
  if (!el) return;
  const query = String(q || '').trim();
  if (!query) { clearHint(); return; }
  if (savedHint === null) savedHint = el.innerHTML;
  const rows = await countsFor(query, exclude);
  const parts = rows.map(r => '<a href="' + r.url + '?q=' + encodeURIComponent(query) + '">' + phrase(r.n, r.forms) + '</a>');
  el.classList.add('xfam-hint');
  el.innerHTML = parts.length
    ? 'لا توجد نتائج هنا، لكن توجد ' + parts.join(' · ')
    : 'لا توجد نتائج في الفهرست. جرّب كلمات أقل.';
}

function crossEl() {
  let el = document.getElementById('xfam-cross');
  if (el) return el;
  const top = document.querySelector('.result-top');
  if (!top) return null;
  el = document.createElement('p');
  el.id = 'xfam-cross';
  el.className = 'xfam-cross';
  el.hidden = true;
  top.insertAdjacentElement('afterend', el);
  return el;
}

export async function showCrossLine(q) {
  const el = crossEl();
  if (!el) return;
  const query = String(q || '').trim();
  if (!query) { el.hidden = true; el.innerHTML = ''; return; }
  const rows = await countsFor(query, 'theses');
  if (!rows.length) { el.hidden = true; el.innerHTML = ''; return; }
  el.innerHTML = 'وفيه كمان ' + rows.map(r =>
    '<a href="' + r.url + '?q=' + encodeURIComponent(query) + '">' + phrase(r.n, r.forms) + '</a>').join(' · ');
  el.hidden = false;
}

// ---------- مجموعات الرئيسية ----------
const GROUPS = [
  { key: 'books', title: 'الكتب', url: 'books.html', base: 'data/books/ix/', meta: 'data/books/meta/', kind: 'arr',
    link: r => 'book.html?id=' + encodeURIComponent(r[0]), titleOf: r => r[1], subOf: r => r[2] || '' },
  { key: 'articles', title: 'المقالات العلمية', url: 'articles.html', base: 'data/art/ix/', meta: 'data/art/meta/', kind: 'arr',
    link: r => 'article.html?doi=' + encodeURIComponent(r[0]), titleOf: r => r[1], subOf: r => (r[3] || '') },
  { key: 'patents', title: 'البراءات', url: 'patents.html', base: 'data/patents/ix/', meta: 'data/patents/meta/', kind: 'arr',
    link: r => 'patent.html?id=' + encodeURIComponent(r[0]), titleOf: r => r[1], subOf: r => (r[3] || '') },
];

async function refsArr(base, toks) {
  const sets = [];
  for (const t of toks) {
    const d = await loadJSON(base + shardKeyOf(t) + '.json');
    if (!d) return [];
    let post = d[t];
    if (!post) { for (const k in d) { if (k.startsWith(t)) { post = d[k]; break; } } }
    if (!post) return [];
    sets.push(post.map(p => p[0] + ':' + p[1]));
  }
  sets.sort((a, b) => a.length - b.length);
  let cur = new Set(sets[0]);
  for (let i = 1; i < sets.length; i++) {
    const nx = new Set(sets[i]);
    cur = new Set([...cur].filter(x => nx.has(x)));
    if (!cur.size) break;
  }
  return [...cur];
}

async function titlesFor(fam, refs) {
  const want = refs.slice(0, 3);
  const out = [];
  for (const ref of want) {
    const [s, i] = ref.split(':');
    const rows = await loadJSON(fam.meta + s + '.json');
    const r = rows && rows[parseInt(i, 10)];
    if (r) out.push(r);
  }
  return out;
}

function groupsEl() {
  let el = document.getElementById('xgroups');
  if (el) return el;
  const sec = document.querySelector('.results-section');
  if (!sec) return null;
  el = document.createElement('section');
  el.id = 'xgroups';
  el.className = 'section xgroups';
  sec.insertAdjacentElement('afterend', el);
  return el;
}

export async function renderGroups(q) {
  // الرئيسية بقت بتعرض كروت الأعداد بس — مفيش مجموعات
  if (document.body.classList.contains('home') || document.getElementById('picks')) {
    const g0 = document.getElementById('xgroups');
    if (g0) { g0.innerHTML = ''; g0.hidden = true; }
    return;
  }
  const el = groupsEl();
  if (!el) return;
  const query = String(q || '').trim();
  const toks = [...new Set(tokenize(query))].filter(Boolean);
  if (!toks.length) { el.innerHTML = ''; el.hidden = true; return; }
  const parts = [];
  await Promise.all(GROUPS.map(async f => {
    let refs = [];
    try { refs = await refsArr(f.base, toks); } catch (e) { refs = []; }
    if (!refs.length) return;
    const rows = await titlesFor(f, refs);
    const items = rows.map(r => '<li><a href="' + f.link(r) + '"><bdi>' + esc(f.titleOf(r)) + '</bdi></a>'
      + (f.subOf(r) ? ' <small>' + esc(String(f.subOf(r)).slice(0, 60)) + '</small>' : '') + '</li>').join('');
    parts.push({ n: refs.length, html: '<div class="xgroup"><h3>' + f.title + ' <span>(' + refs.length.toLocaleString('en-US') + ')</span></h3>'
      + '<ul>' + items + '</ul>'
      + '<a class="xall" href="' + f.url + '?q=' + encodeURIComponent(query) + '">كل نتايج ' + f.title + '</a></div>', order: refs.length });
  }));
  // مجلات
  try {
    if (!journalsP) journalsP = loadJSON('data/art/journals.json');
    const list = await journalsP;
    if (Array.isArray(list)) {
      const nt = toks.map(norm);
      const hits = list.filter(r => nt.some(t => norm(r[0] || '').includes(t)));
      if (hits.length) {
        parts.push({ n: hits.length, html: '<div class="xgroup"><h3>المجلات العلمية <span>(' + hits.length.toLocaleString('en-US') + ')</span></h3><ul>'
          + hits.slice(0, 3).map(r => '<li><a href="articles.html?journal=' + encodeURIComponent(r[0]) + '">' + esc(r[0]) + '</a> <small>' + r[1] + ' مقالة</small></li>').join('')
          + '</ul><a class="xall" href="magazines.html?q=' + encodeURIComponent(query) + '">كل نتايج المجلات العلمية</a></div>', order: hits.length });
      }
    }
  } catch (e) { /* تجاهل */ }
  if (!parts.length) { el.innerHTML = ''; el.hidden = true; return; }
  parts.sort((a, b) => b.order - a.order);
  el.innerHTML = '<div class="wrap"><div class="section-head"><div><h2>نتائج في عائلات أخرى</h2>'
    + '<p>نفس الكلمة في باقي الفهرست.</p></div></div><div class="xgrid">'
    + parts.map(p => p.html).join('') + '</div></div>';
  el.hidden = false;
}

// ---------- كروت أعداد العائلات تحت خانة البحث ----------
const CARD_KEYS = ['books', 'theses', 'articles', 'magazines', 'patents'];
const ZERO_TEXT = {
  books: 'لا توجد كتب في هذا الموضوع',
  theses: 'لا توجد رسائل علمية في هذا الموضوع',
  articles: 'لا توجد مقالات علمية في هذا الموضوع',
  magazines: 'لا توجد مجلات علمية في هذا الموضوع'
};

export async function countsAll(q) {
  const toks = [...new Set(tokenize(q))].filter(Boolean);
  const out = CARD_KEYS.map(k => ({ ...FAM.find(f => f.key === k), n: 0 }));
  if (!toks.length) return out;
  await Promise.all(out.map(async f => {
    try {
      if (f.kind === 'mag') f.n = await countMagazines(toks);
      else if (f.key === 'books') { const bc = await booksCounts(f, toks, q); f.n = bc.n; f.copies = bc.copies; }
      else f.n = await countFam(f, toks);
    } catch (e) { f.n = 0; }
  }));
  return out;
}

function cardsEl() {
  let el = document.getElementById('fam-cards');
  if (el) return el;
  const hero = document.querySelector('.hero');
  if (!hero) return null;
  el = document.createElement('section');
  el.id = 'fam-cards';
  el.className = 'famcards';
  el.hidden = true;
  hero.insertAdjacentElement('afterend', el);
  return el;
}

let famRows = null, famQuery = '', famOver = {};

function famCardHTML(r, query) {
  const t = (window.SITE && window.SITE.texts) || {};
  const label = t['family.' + r.key] || r.title || r.key;
  const n = famOver[r.key] !== undefined ? famOver[r.key] : r.n;
  if (!n) {
    return '<div class="famcard empty" data-fam="' + r.key + '"><b>' + label + '</b><span>' + (ZERO_TEXT[r.key] || 'لا نتائج') + '</span></div>';
  }
  let txt = phrase(n, r.forms);
  if (r.key === 'books' && r.copies && r.copies > n) {
    txt += ' · ' + phrase(r.copies, ['نسخة واحدة', 'نسختان', 'نسخ', 'نسخة']);
  }
  return '<a class="famcard" data-fam="' + r.key + '" href="' + r.url + '?q=' + encodeURIComponent(query) + '"><b>' + label
    + '</b><span>' + txt + '</span></a>';
}

function paintFamCards() {
  const el = document.getElementById('fam-cards');
  if (!el || !famRows) return;
  const cap = +(window.SITE && window.SITE.limits && window.SITE.limits.home_family_cards || 5);
  const shown = famRows.filter(r => (famOver[r.key] !== undefined ? famOver[r.key] : r.n) > 0).slice(0, Math.max(1, cap));
  if (!shown.length) { el.innerHTML = ''; el.hidden = true; return; }
  el.innerHTML = '<div class="wrap"><div class="famcards-grid">' + shown.map(r => famCardHTML(r, famQuery)).join('') + '</div></div>';
  el.hidden = false;
}

export async function renderFamCards(q) {
  const el = cardsEl();
  if (!el) return;
  const query = String(q || '').trim();
  const picks = document.getElementById('picks');
  if (!query) {
    famRows = null; famQuery = ''; famOver = {};
    el.hidden = true; el.innerHTML = '';
    if (picks) picks.hidden = false;
    return;
  }
  const rows = await countsAll(query);
  famRows = rows; famQuery = query; famOver = {};
  // العدد ممكن يكون وصل قبل ما الكروت تترسم — ناخده من search.js لو موجود
  const t = window.__thesCounts;
  if (t && t.q === famQuery) famOver.theses = t.total;
  paintFamCards();
  if (picks) picks.hidden = true;
}

// عدد الرسائل في الكارت = نفس رقم صفحة الرسائل بالظبط (search.js هو اللي بيحسبه).
document.addEventListener('thes-counts', () => {
  const t = window.__thesCounts;
  if (!t || !t.q || !famRows || t.q !== famQuery) return;
  if (famOver.theses === t.total) return;
  famOver.theses = t.total;
  paintFamCards();
});

// عدّ الأعمال والنسخ من كل الـrefs (مش من شريحة محمّلة)
export async function worksFromRefs(refs) {
  const copies = refs.length;
  if (!copies) return { works: 0, copies: 0 };
  const byShard = new Map();
  for (const ref of refs) {
    const i = ref.lastIndexOf(':');
    const sh = ref.slice(0, i), idx = parseInt(ref.slice(i + 1), 10);
    if (!byShard.has(sh)) byShard.set(sh, []);
    byShard.get(sh).push(idx);
  }
  const works = new Set();
  const shards = [...byShard.keys()];
  // بالتوازي على دفعات — التحميل المتسلسل كان بيعلّق البحث على الكلمات الشائعة
  for (let i = 0; i < shards.length; i += 24) {
    const chunk = shards.slice(i, i + 24);
    const maps = await Promise.all(chunk.map(sh => loadJSON('data/books/work/' + sh + '.json', WORKS_V).catch(() => null)));
    for (let j = 0; j < chunk.length; j++) {
      const map = maps[j];
      if (!Array.isArray(map)) continue;
      for (const idx of byShard.get(chunk[j])) { if (map[idx] != null) works.add(map[idx]); }
    }
  }
  return { works: works.size, copies };
}
