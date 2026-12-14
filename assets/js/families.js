// One search box on the homepage -> results grouped by family with counts.
// Theses counts come from search.js (it owns the theses index); articles and
// magazines are counted here from their own sharded data.
import { norm, tokenize, variants, keyFor, shardFile } from './text.js';

const ART = 'data/art/';
const cache = new Map();
const loadJSON = u => {
  if (!cache.has(u)) cache.set(u, fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null));
  return cache.get(u);
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => Number(n || 0).toLocaleString('ar-EG');

let mf = null, journals = null, split = [];
const box = () => document.getElementById('families');
const input = () => document.getElementById('q');

async function articleCount(toks) {
  if (!toks.length) return 0;
  if (!mf) { mf = await loadJSON(ART + 'ix/manifest.json'); split = (mf && mf.split) || []; }
  if (!mf) return 0;
  const keyOf = v => keyFor(v, split);
  const keys = [...new Set(toks.flatMap(t => variants(t).map(keyOf)))];
  const shards = await Promise.all(keys.map(k => loadJSON(ART + 'ix/' + shardFile(k) + '.json')));
  const byKey = new Map(keys.map((k, i) => [k, shards[i]]));
  const sets = toks.map(t => {
    const set = new Set();
    for (const v of variants(t)) {
      const b = byKey.get(keyOf(v));
      if (!b) continue;
      if (b[v]) { for (const p of b[v]) set.add(p[0] + ':' + p[1]); continue; }
      for (const tk in b) if (tk.startsWith(v)) for (const p of b[tk]) set.add(p[0] + ':' + p[1]);
    }
    return set;
  }).sort((a, b) => a.size - b.size);
  let cur = sets[0] || new Set();
  for (let i = 1; i < sets.length; i++) {
    const next = new Set();
    for (const d of cur) if (sets[i].has(d)) next.add(d);
    cur = next;
    if (!cur.size) break;
  }
  return cur.size;
}

async function magazineCount(toks) {
  if (!journals) journals = await loadJSON(ART + 'journals.json');
  if (!journals || !toks.length) return 0;
  let n = 0;
  for (const [name] of journals) {
    const nn = norm(name);
    if (toks.every(t => nn.includes(t))) n++;
  }
  return n;
}

function paint(counts, q) {
  const el = box();
  if (!el) return;
  if (!q) { el.hidden = true; el.innerHTML = ''; return; }
  const enc = encodeURIComponent(q);
  const theses = (counts.total === null || counts.total === undefined) ? null : counts.total;
  const sub = (counts.phd === null || counts.ma === null) ? '' :
    '<small>منها دكتوراه ' + nf(counts.phd) + ' · ماجستير ' + nf(counts.ma) + '</small>';
  const rows = [
    ['مقالات وأبحاث', counts.articles, 'articles.html?q=' + enc, ''],
    ['رسائل جامعية', theses, 'theses.html?q=' + enc, sub],
    ['كتب', 0, '', ''],
    ['المجلات', counts.magazines, 'magazines.html?q=' + enc, '']
  ];
  el.innerHTML = rows.map(([label, n, href, extra]) => {
    const inner = '<b>' + label + '</b>' + extra + '<span>' + (n === null ? '…' : nf(n)) + '</span>';
    return href
      ? '<a class="fam' + (n ? '' : ' off') + '" href="' + href + '">' + inner + '</a>'
      : '<div class="fam off">' + inner + '</div>';
  }).join('');
  el.hidden = false;
}

let seq = 0, timer = null;
async function update() {
  const q = (input() && input().value || '').trim();
  const toks = tokenize(q);
  if (!q) { paint({}, ''); return; }
  const my = ++seq;
  const tc = window.__thesCounts && window.__thesCounts.q === q ? window.__thesCounts : null;
  const counts = { total: tc ? tc.total : null, phd: tc ? tc.phd : null, ma: tc ? tc.ma : null, articles: null, magazines: null };
  paint(counts, q);
  const [a, m] = await Promise.all([articleCount(toks), magazineCount(toks)]);
  if (my !== seq) return;
  counts.articles = a; counts.magazines = m;
  const tc2 = window.__thesCounts && window.__thesCounts.q === q ? window.__thesCounts : null;
  if (tc2) { counts.total = tc2.total; counts.phd = tc2.phd; counts.ma = tc2.ma; }
  paint(counts, q);
}

document.addEventListener('thes-counts', () => { if (input() && input().value.trim()) update(); });
const i = input();
if (i) i.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(update, 260); });
const params = new URLSearchParams(location.search);
if (params.get('q') && i) { i.value = params.get('q'); update(); }

// بعد أي بحث، ننزّل الصفحة على صف العائلات عشان يبان تحت خانة البحث.
function reveal() {
  const el = box();
  if (!el || el.hidden) return;
  const top = el.getBoundingClientRect().top + window.scrollY - 96;
  if (top > window.scrollY + 8) window.scrollTo({ top, behavior: 'auto' });
}
const form = document.getElementById('search-form');
if (form) form.addEventListener('submit', () => setTimeout(reveal, 420));
const clr = document.getElementById('clear');
if (clr) clr.addEventListener('click', () => setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 60));
window.addEventListener('load', () => { if (params.get('q')) { setTimeout(reveal, 500); setTimeout(reveal, 1400); } });
setTimeout(() => { if (params.get('q')) reveal(); }, 1200);
