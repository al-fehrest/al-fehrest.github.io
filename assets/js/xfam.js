// عدّ نتائج كلمة بحث في العائلات التانية — بيشتغل وقت الصفر بس.
import { tokenize, norm, shardFile } from './text.js';
import { loadJSON } from './gz.js';

const FAM = [
  { key: 'books', url: 'books.html', base: 'data/books/ix/', kind: 'arr', forms: ['كتاب واحد', 'كتابان', 'كتب', 'كتاب'] },
  { key: 'theses', url: 'theses.html', base: 'search/idx/', kind: 'dict', forms: ['رسالة علمية واحدة', 'رسالتان علميتان', 'رسائل علمية', 'رسالة علمية'] },
  { key: 'articles', url: 'articles.html', base: 'data/art/ix/', kind: 'arr', forms: ['مقال واحد', 'مقالان', 'مقالات', 'مقال'] },
  { key: 'magazines', url: 'magazines.html', base: null, kind: 'mag', forms: ['مجلة واحدة', 'مجلتان', 'مجلات', 'مجلة'] },
  { key: 'patents', url: 'patents.html', base: 'data/patents/ix/', kind: 'arr', forms: ['براءة واحدة', 'براءتان', 'براءات', 'براءة'] },
];

let journalsP = null;

function shardKeyOf(tok) {
  return shardFile([...tok].slice(0, 2).join(''));
}

async function countArr(base, toks) {
  const sets = [];
  for (const t of toks) {
    const d = await loadJSON(base + shardKeyOf(t) + '.json');
    if (!d) return 0;
    let post = d[t];
    if (!post) {
      for (const k in d) { if (k.startsWith(t)) { post = d[k]; break; } }
    }
    if (!post) return 0;
    const s = new Set();
    for (const p of post) s.add(p[0] + ':' + p[1]);
    sets.push(s);
  }
  sets.sort((a, b) => a.size - b.size);
  let res = sets[0];
  for (let i = 1; i < sets.length; i++) {
    res = new Set([...res].filter(x => sets[i].has(x)));
    if (!res.size) return 0;
  }
  return res.size;
}

async function countDict(base, toks) {
  const sets = [];
  for (const t of toks) {
    const d = await loadJSON(base + shardKeyOf(t) + '.json');
    if (!d) return 0;
    let post = d[t];
    if (!post) {
      for (const k in d) { if (k.startsWith(t)) { post = d[k]; break; } }
    }
    if (!post) return 0;
    sets.push(new Set(Object.keys(post)));
  }
  sets.sort((a, b) => a.size - b.size);
  let res = sets[0];
  for (let i = 1; i < sets.length; i++) {
    res = new Set([...res].filter(x => sets[i].has(x)));
    if (!res.size) return 0;
  }
  return res.size;
}

async function countMagazines(toks) {
  if (!journalsP) journalsP = loadJSON('data/art/journals.json');
  const list = await journalsP;
  if (!Array.isArray(list)) return 0;
  const nt = toks.map(norm);
  let n = 0;
  for (const row of list) {
    const name = norm(row[0] || '');
    if (nt.some(t => name.includes(t))) n++;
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
      if (f.kind === 'arr') n = await countArr(f.base, toks);
      else if (f.kind === 'dict') n = await countDict(f.base, toks);
      else n = await countMagazines(toks);
    } catch (e) { n = 0; }
    if (n > 0) out.push({ ...f, n });
  }));
  return out.sort((a, b) => b.n - a.n);
}

export function phrase(n, forms) {
  if (n === 1) return forms[0];
  if (n === 2) return forms[1];
  const w = n >= 3 && n <= 10 ? forms[2] : forms[3];
  return n.toLocaleString('ar-EG') + ' ' + w;
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function mount() {
  let el = document.getElementById('xfam');
  if (el) return el;
  const box = document.querySelector('.hero .searchbox');
  if (!box) return null;
  el = document.createElement('p');
  el.id = 'xfam';
  el.className = 'xfam-hint';
  el.hidden = true;
  box.insertAdjacentElement('afterend', el);
  return el;
}

export function clearHint() {
  const el = document.getElementById('xfam');
  if (el) { el.hidden = true; el.innerHTML = ''; }
}

// q: كلمة البحث، exclude: العائلة الحالية (أو null للرئيسية)
export async function showZeroHint(q, exclude) {
  const el = mount();
  if (!el) return;
  const query = String(q || '').trim();
  if (!query) { clearHint(); return; }
  const rows = await countsFor(query, exclude);
  const parts = rows.map(r => '<a href="' + r.url + '?q=' + encodeURIComponent(query) + '">' + phrase(r.n, r.forms) + '</a>');
  if (!parts.length) {
    el.innerHTML = 'مفيش نتايج في الفهرست كله. جرّب كلمات أقل أو اسم المؤلف.';
  } else {
    const lead = exclude ? 'مفيش نتائج هنا، لكن فيه ' : 'مفيش نتايج في الرسائل، لكن فيه ';
    el.innerHTML = lead + parts.join(' و') + ' بنفس الكلمة.';
  }
  el.hidden = false;
}
