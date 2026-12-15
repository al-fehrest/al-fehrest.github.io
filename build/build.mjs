import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { norm, indexTokens, shardKey, shardFile } from '../assets/js/text.js';

// تصنيف ISCED-F 2013 يُحدَّث من السجلات قبل بناء الصفحات (بدون أي تخمين: الحقول الصريحة فقط).
try {
  const ROOT0 = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  if (!process.env.ISCED_SKIP) execFileSync('python3', [path.join(ROOT0, 'build', 'isced.py')], { stdio: 'inherit' });
} catch (e) { console.error('isced.py failed', e.message); }

const DEPT_JUNK = /^(?:theses?|'?s\s+theses|doctoral\s+dissertations?|masters?\s+dissertations?|master'?s\s+theses|research|articles?|papers?|رسائل|رسائل الماجستير|رسائل الدكتوراه)$/i;
function cleanDept(v) {
  let s = String(v || '').replace(/\u0640/g, '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/^\s*\d+\s*[\.\)\-:]\s*/, '').trim();
  const m = s.match(/^(?:masters?|doctoral)\s+dissertations?\s*:\s*(.+?)(?:\s*[—–-]\s*college of .*)?$/i);
  if (m) s = m[1].trim();
  s = s.replace(/\s*[—–-]\s*college of .*$/i, '').trim();
  if (DEPT_JUNK.test(s)) return '';
  return s;
}
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://osamafwz.github.io/alfihrist';
const SLOGAN = 'الفهرست: مفتاح الرسالة';
const LOGO = 'assets/logo-gold-96.png';
const BUILD_DATE = new Date().toISOString().slice(0, 10);
const PER_PAGE = 30;
// cache-busting version for static assets: changes whenever css/js change
const OG_IMAGE = (() => {
  const files = fs.readdirSync(path.join(ROOT, 'assets')).filter(f => /^og-cover-[0-9a-f]+\.png$/.test(f)).sort();
  return files.length ? 'assets/' + files[files.length - 1] : 'assets/og.png';
})();
const SHARE_HTML = fs.readFileSync(path.join(ROOT, 'build/partials/share.html'), 'utf8').trim();
const ASSET_V = (() => {
  const h = crypto.createHash('sha1');
  for (const f of ['assets/css/site.css', 'assets/js/search.js', 'assets/js/page.js', 'assets/js/counts.js', 'assets/js/text.js', 'assets/js/families.js', 'assets/js/iscedlist.js', 'assets/js/srcbox.js', 'assets/js/jsonld.js']) {
    try { h.update(fs.readFileSync(path.join(ROOT, f))); } catch {}
  }
  return h.digest('hex').slice(0, 10);
})();

const data = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'data/theses.json.gz'))).toString('utf8'));
const topicDefs = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/topics.json'), 'utf8')).topics;
const RECS = data.records;
const ART_TOTAL = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data/art/manifest.json'), 'utf8')).count || 0; } catch { return 0; }
})();
const BOOKS_TOTAL = (() => {
  try { const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/books/manifest.json'), 'utf8')); return m.groups || m.count || 0; } catch { return 0; }
})();

// أعداد مقالات المجلات تُحسب من عائلة المقالات نفسها وقت البناء (مش رقم مخزّن)
function recountJournals() {
  const dir = path.join(ROOT, 'data', 'art', 'meta');
  const counts = new Map();
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.json(\.gz)?$/.test(f)) continue;
    let raw = fs.readFileSync(path.join(dir, f));
    if (f.endsWith('.gz')) { try { raw = zlib.gunzipSync(raw); } catch { continue; } }
    let arr; try { arr = JSON.parse(raw.toString('utf8')); } catch { continue; }
    if (!Array.isArray(arr)) continue;
    for (const r of arr) {
      const j = String((r && r[3]) || '').trim();
      if (j) { counts.set(j, (counts.get(j) || 0) + 1); n++; }
    }
  }
  return { counts, n };
}

const MAG_TOTAL = (() => {
  try {
    const p = path.join(ROOT, 'data/art/journals.json');
    const list = JSON.parse(fs.readFileSync(p, 'utf8'));
    const { counts } = recountJournals();
    let fixed = 0;
    const out = list.map(([name, oldCount]) => {
      const c = counts.get(name);
      if (c === undefined) return [name, oldCount];
      if (c !== oldCount) fixed++;
      return [name, c];
    });
    out.sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'ar'));
    fs.writeFileSync(p, JSON.stringify(out));
    console.log('journals recounted: ' + fixed + ' counts fixed, ' + out.length + ' journals');
    return out.length;
  } catch (e) { console.log('journals recount failed: ' + e.message); return 0; }
})();
const HERO_STATS = [
  ['الكتب', BOOKS_TOTAL, 'books.html'],
  ['الرسائل العلمية', RECS.length, 'theses.html'],
  ['المقالات العلمية', ART_TOTAL, 'articles.html'],
  ['المجلات العلمية', MAG_TOTAL, 'magazines.html'],
];

const GRAND_TOTAL = () => RECS.length + ART_TOTAL + BOOKS_TOTAL + PATENTS_TOTAL + MAG_TOTAL;
const PATENTS_TOTAL = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data/patents/manifest.json'), 'utf8')).count || 0; } catch { return 0; }
})();
try { fs.writeFileSync(path.join(ROOT, 'data', 'grand_total.json'), JSON.stringify({ total: GRAND_TOTAL() })); } catch {}
let DEAD_LINKS = new Set();
try { DEAD_LINKS = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'dead-links.json'), 'utf8')).ids || []); } catch {}

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n).toLocaleString('en-US');
const trim = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n).replace(/[\s،,.:;]+$/, '') + '…'; };
const DEG = { ma: 'ماجستير', phd: 'دكتوراه', diploma: 'دبلوم عالي' };
const LANG = { ar: 'العربية', en: 'الإنجليزية', fr: 'الفرنسية', other: 'لغة أخرى' };
const AR = /[\u0600-\u06FF]/;

/* ---------- prepare records ---------- */
const SOURCE_NAME = { alquds: 'مستودع جامعة القدس', najah: 'مكتبة النجاح الرقمية', qspace: 'QSpace (جامعة قطر)',
  uaeu: 'Scholarworks@UAEU', auce: 'AUC Knowledge Fountain', ust: 'مستودع جامعة العلوم والتكنولوجيا', adu: 'مستودع جامعة أبوظبي',
  sba: 'مستودع جامعة سيدي بلعباس', karbala: 'المستودع الرقمي العراقي (جامعة كربلاء)', old: 'فهرس الرسائل العربية',
  asu: 'مستودع جامعة عين شمس', sustech: 'مستودع جامعة السودان للعلوم والتكنولوجيا', bouira: 'مستودع جامعة البويرة',
  biskra: 'مستودع جامعة بسكرة', bejaia: 'مستودع جامعة بجاية', setif: 'مستودع جامعة سطيف', mascara: 'مستودع جامعة معسكر',
  alg1: 'مستودع جامعة الجزائر 1', tlemcen: 'مستودع جامعة تلمسان', bahrain: 'مستودع جامعة البحرين',
  sharjah: 'مستودع جامعة الشارقة', damascus: 'مستودع جامعة دمشق' };
let i = 0;
for (const r of RECS) {
  r.i = i++;
  const sourceUrl = (r.url || '').trim();
  r.sourceUrl = sourceUrl;
  r.url = `thesis.html?id=${encodeURIComponent(r.id)}`;
  r.langLabel = LANG[r.language] || 'العربية';
  r.degLabel = DEG[r.degree] || '';
  r.titleAr = AR.test(r.title) ? r.title : '';
  r.titleEn = r.title_en || (AR.test(r.title) ? '' : r.title);
  r.collegeAr = cleanDept(r.college || '');
  r.topicLinks = [];
  r.urlCanon = `${BASE}/thesis.html?id=${encodeURIComponent(r.id)}`;
  r.urlHref = sourceUrl || (r.handle ? `https://hdl.handle.net/${r.handle}` : (r.download || ''));
  r.linkDead = r.linkStatus === 'dead' || !/^https?:\/\//.test(r.urlHref);
  const dl = (r.download || '').trim();
  r.fileHref = (/^https?:\/\//.test(dl) && !DEAD_LINKS.has(r.id)) ? dl : '';
  r.sourceName = SOURCE_NAME[r.source] || 'مستودع جامعي';
}
const LANG_COUNT = { ar: RECS.filter(r => !r.language || r.language === 'ar').length, en: RECS.filter(r => r.language === 'en').length, other: RECS.filter(r => r.language && r.language !== 'ar' && r.language !== 'en').length };
const UNI_COUNT = new Map();
const uniKey = s => String(s || 'غير محددة').replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/\s+/g, ' ').trim();
const UNI_VARIANTS = new Map();
for (const r of RECS) { const u = r.university || 'غير محددة'; const k = uniKey(u); if (!UNI_VARIANTS.has(k)) UNI_VARIANTS.set(k, new Map()); const m = UNI_VARIANTS.get(k); m.set(u, (m.get(u) || 0) + 1); }
const UNI_CANON = new Map();
for (const [k, m] of UNI_VARIANTS) { const best = [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]; for (const name of m.keys()) UNI_CANON.set(name, best); }
const canonUni = u => UNI_CANON.get(u || 'غير محددة') || (u || 'غير محددة');
for (const r of RECS) { const u = canonUni(r.university); UNI_COUNT.set(u, (UNI_COUNT.get(u) || 0) + 1); }
const UNIS = [...UNI_COUNT.entries()].sort((a, b) => b[1] - a[1]);
const YEARS = [...new Set(RECS.map(r => r.year).filter(Boolean))].sort((a, b) => b - a);

/* ---------- universities: slug + pages ---------- */
const AR2LAT = { 'ا':'a','أ':'a','إ':'e','آ':'aa','ب':'b','ت':'t','ث':'th','ج':'j','ح':'h','خ':'kh','د':'d','ذ':'dh','ر':'r','ز':'z','س':'s','ش':'sh','ص':'s','ض':'d','ط':'t','ظ':'z','ع':'e','غ':'gh','ف':'f','ق':'q','ك':'k','ل':'l','م':'m','ن':'n','ه':'h','و':'w','ي':'y','ى':'a','ة':'a','ء':'','ئ':'e','ؤ':'o','ﻻ':'la' };
function uniSlug(name) {
  let out = '';
  for (const ch of String(name || '').normalize('NFKC')) {
    if (AR2LAT[ch] != null) out += AR2LAT[ch];
    else if (/[a-zA-Z0-9]/.test(ch)) out += ch.toLowerCase();
    else out += '-';
  }
  out = out.replace(/-+/g, '-').replace(/^-|-$/g, '');
  return (out || 'uni').slice(0, 44).replace(/-$/, '');
}
const UNI_META = new Map();
UNIS.forEach(([name, count], n) => {
  const slug = uniSlug(name);
  const base = `${n + 1}-${slug}`;
  UNI_META.set(name, { name, count, n, slug, first: `${base}.html`, url: `uni/${base}.html` });
});
const UNI_ID = new Map(UNIS.map(([name], n) => [name, n]));

/* ---------- topics ---------- */
const TOPIC_ICON = { business: '▤', social: '◉', education: '▧', engineering: '⌘', medicine: '✚', literature: '文',
  science: '⚗', law: '§', sharia: '۞', computing: '⌨', psychology: '◌', agriculture: '♧', arts: '✧', sport: '◇', other: '＋' };
const topics = [];
for (const t of topicDefs) {
  const members = RECS.filter(r => r.topic === t.slug);
  if (!members.length) continue;
  topics.push({ slug: t.slug, name: t.name, count: members.length, records: members, url: `topic/${t.slug}.html`, icon: TOPIC_ICON[t.slug] || '◆' });
}
topics.sort((a, b) => ((a.slug === 'other') - (b.slug === 'other')) || b.count - a.count);
const topicBySlug = new Map(topics.map(t => [t.slug, t]));
for (const r of RECS) { const t = topicBySlug.get(r.topic); if (t) r.topicLinks = [t]; }

/* ---------- similar (grouped, cheap) ---------- */
const groups = new Map();
for (const r of RECS) {
  const k = (r.topic || 'other') + '|' + norm(r.college || r.university || '').slice(0, 40);
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(r);
}
for (const list of groups.values()) list.sort((a, b) => (a.year || 0) - (b.year || 0) || a.i - b.i);
for (const r of RECS) {
  const k = (r.topic || 'other') + '|' + norm(r.college || r.university || '').slice(0, 40);
  let list = groups.get(k);
  if (!list || list.length < 5) list = topicBySlug.get(r.topic)?.records || list || [];
  const idx = list.indexOf(r);
  const picks = [];
  if (idx >= 0) {
    for (let d = 1; d < list.length && picks.length < 4; d++) {
      if (list[idx - d]) picks.push(list[idx - d]);
      if (list[idx + d] && picks.length < 4) picks.push(list[idx + d]);
    }
  }
  if (picks.length < 4) for (const o of list) { if (picks.length >= 4) break; if (o !== r && !picks.includes(o)) picks.push(o); }
  r.similar = picks.slice(0, 4);
}

/* ---------- html helpers ---------- */
// الهيدر قالب واحد مشترك: build/partials/header.html + nav.json
const NAV = JSON.parse(fs.readFileSync(path.join(ROOT, 'build/partials/nav.json'), 'utf8'));
const HEADER_TPL = fs.readFileSync(path.join(ROOT, 'build/partials/header.html'), 'utf8');
function head({ title, desc, canonical, rel, ogType = 'website', jsonld = '', extra = '', ogTitle = '', titleExact = '' }) {
  const t = titleExact || (title ? `${title} · الفهرست` : 'الفهرست · فهرس الرسائل الجامعية العربية');
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8"><meta name="theme-color" content="#000000">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">

<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="الفهرست">
<meta property="og:title" content="${esc(ogTitle || t)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${BASE}/${OG_IMAGE}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="الفهرست — فهرس الرسائل الجامعية العربية">
<meta name="twitter:image" content="${BASE}/${OG_IMAGE}">
<meta name="twitter:image:alt" content="الفهرست — فهرس الرسائل الجامعية العربية">
<meta property="og:locale" content="ar_AR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(ogTitle || t)}">
<meta name="twitter:description" content="${esc(desc)}">
<link rel="icon" href="${rel}assets/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="${rel}assets/favicon-32.png">
<link rel="icon" type="image/png" sizes="16x16" href="${rel}assets/favicon-16.png">
<link rel="apple-touch-icon" href="${rel}assets/apple-touch-icon.png">
<link rel="preload" as="font" type="font/woff2" href="${rel}assets/fonts/plex-ar-400.woff2" crossorigin>
<link rel="stylesheet" href="${rel}assets/css/site.css?v=${ASSET_V}">
${jsonld ? `<script type="application/ld+json">${jsonld}</script>` : ''}
${extra}
</head>
<body>`;
}
function header(rel, current) {
  const items = NAV;
  const links = items.map(([h, l, cls, sh]) => {
    const label = sh ? `<span class="lbl-long">${l}</span><span class="lbl-short">${sh}</span>` : l;    return `<a href="${rel}${h}"${cls ? ` class="${cls}"` : ''}${current === h ? ' aria-current="page"' : ''}>${label}</a>`;
  }).join('<span class="nav-sep" aria-hidden="true"></span>');
  return HEADER_TPL
    .replace(/\{\{REL\}\}/g, rel)
    .replace('{{NAV}}', links)
    .replace('{{COUNT}}', num(RECS.length + ART_TOTAL + BOOKS_TOTAL + PATENTS_TOTAL + MAG_TOTAL));
}
function footer(rel) {
  return `<footer class="footer"><div class="wrap">
  <div class="footer-inner">
    <div><h3>الفهرست</h3><p>مساحة عربية لاكتشاف المعرفة العلمية.</p></div>
    <div><h3>النسخة الحالية</h3><p>${num(RECS.length + ART_TOTAL + BOOKS_TOTAL + PATENTS_TOTAL + MAG_TOTAL)} سجل في 5 عائلات.</p></div>
    <div><h3>تصفح</h3><nav class="footer-nav">${NAV.filter(([h]) => h !== 'isced.html').map(([h, l]) => `<a href="${rel}${h}">${l}</a>`).join('')}</nav></div>
  </div>
  <div class="footer-bottom"><span>© الفهرست · ${esc(SLOGAN)}</span>
    ${SHARE_HTML}<span>آخر تحديث للفهرست: ${BUILD_DATE}</span></div>
</div></footer>
<script src="${rel}assets/js/page.js?v=${ASSET_V}" defer></script>
<script type="module" src="${rel}assets/js/counts.js?v=${ASSET_V}"></script>
</body>
</html>`;
}
const write = (rel, html) => { const p = path.join(ROOT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, html); };
function pager(cur, total, hrefOf) {
  if (total <= 1) return '';
  const out = [];
  if (cur > 1) out.push(`<a href="${hrefOf(cur - 1)}" rel="prev">السابق</a>`);
  const wanted = new Set([1, total, cur, cur - 1, cur + 1, cur - 2, cur + 2].filter(n => n >= 1 && n <= total));
  const list = [...wanted].sort((a, b) => a - b);
  let prev = 0;
  for (const n of list) {
    if (n - prev > 1) out.push('<span class="gap">…</span>');
    out.push(n === cur ? `<span class="on" aria-current="page">${num(n)}</span>` : `<a href="${hrefOf(n)}">${num(n)}</a>`);
    prev = n;
  }
  if (cur < total) out.push(`<a href="${hrefOf(cur + 1)}" rel="next">التالي</a>`);
  return `<nav class="pager" aria-label="ترقيم الصفحات">${out.join('')}</nav>`;
}
const recordCard = (r, rel = '') => `<li class="record">
  <div>
    <h3><a href="${rel}${r.url}" dir="auto">${esc(trim(r.title, 165))}</a></h3>
    <p class="record-meta">${r.author ? `<span class="who">${esc(trim(r.author, 46))}</span>` : ''}<span>${esc(canonUni(r.university))}</span>${r.year ? `<span>${esc(r.year)}</span>` : ''}${r.collegeAr ? `<span>${esc(trim(r.collegeAr, 40))}</span>` : ''}</p>
    <div class="tags">${r.topicLinks[0] ? `<span class="tag">${esc(r.topicLinks[0].name)}</span>` : ''}${r.degLabel ? `<span class="tag gold">${esc(r.degLabel)}</span>` : ''}<span class="tag">${esc(r.langLabel)}</span></div>
  </div>
  <a class="open-record" href="${rel}${r.url}" aria-label="افتح صفحة الرسالة">←</a>
</li>`;

/* ---------- ISCED-F 2013 (تصنيف التخصصات الموحد) ---------- */
const ISCEDX = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'isced.json'), 'utf8')); } catch (e) { return null; } })();
const ISCED_B = (ISCEDX && ISCEDX.taxonomy.broad) || {};
const ISCED_BCOUNT = b => {
  if (!ISCEDX) return 0;
  let n = 0;
  for (const k of ['theses', 'books', 'articles'])
    for (const [c, v] of Object.entries(ISCEDX.counts[k].by_code)) if (c && c.startsWith(b)) n += v;
  return n;
};
const TOPIC_REDIRECT = { medicine: '09', education: '01', business: '04', law: '042', engineering: '07', social: '03', literature: '02', psychology: '031', sharia: '022', science: '05', computing: '06', arts: '02', agriculture: '08', sport: '1014', other: '' };

/* ---------- home ---------- */
const arFirst = (a, b) => ((a.language === 'ar' ? 0 : 1) - (b.language === 'ar' ? 0 : 1));
const latest = (() => {
  const pool = [...RECS].filter(r => r.year).sort((a, b) => arFirst(a, b) || b.year - a.year || a.i - b.i);
  const seenU = new Set(), seenT = new Set(), out = [];
  for (const r of pool) { const u = canonUni(r.university), t = r.topic || 'other'; if (seenU.has(u) || seenT.has(t)) continue; seenU.add(u); seenT.add(t); out.push(r); if (out.length >= 10) break; }
  for (const r of pool) { if (out.length >= 10) break; if (!out.includes(r)) out.push(r); }
  return out;
})();
const homeJson = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite', '@id': BASE + '/#website', name: 'الفهرست', alternateName: 'Al-Fihrist',
      url: BASE + '/', inLanguage: 'ar',
      potentialAction: { '@type': 'SearchAction', target: BASE + '/?q={search_term_string}', 'query-input': 'required name=search_term_string' },
    },
    {
      '@type': 'Organization', '@id': BASE + '/#organization', name: 'الفهرست', alternateName: 'Al-Fihrist',
      url: BASE + '/', logo: { '@type': 'ImageObject', url: BASE + '/assets/logo-gold-96.png' },
    },
  ],
});

// كتلة الهيدر+الهيرو الموحّدة (نفس الرئيسية) — الفرق الوحيد: نص خانة البحث والإجراء
function heroBlock(action, ph, iid) {
  const id = iid || 'q';
  return `<section class="hero">
    <div class="wrap hero-inner">
      <div class="hero-top">
        <div class="hero-lead-row"><p class="hero-lead">ابدأ من هنا.</p><a class="hero-topics" href="isced.html">تصفح حسب التخصص</a></div>
        <div class="hero-stats">${HERO_STATS.map(([label, n, href]) => `<a class="hstat" href="${href}"><span>${num(n)}</span><b>${label}</b></a>`).join('')}</div>
      </div>
      <form class="searchbox" id="search-form" role="search" action="${action}" method="get">
        <span class="glass" aria-hidden="true">⌕</span>
        <input id="${id}" name="q" type="search" placeholder="${ph}" autocomplete="off" spellcheck="false" aria-label="ابحث">
        <button type="button" class="search-clear" id="clear" aria-label="مسح البحث">×</button>
        <button type="submit">ابحث الآن</button>
      </form>
    </div>
  </section>`;
}

const home = head({
  title: SLOGAN, ogTitle: SLOGAN, titleExact: `${SLOGAN} · فهرس الرسائل الجامعية العربية`,
  desc: `${SLOGAN}. فهرس ${num(RECS.length)} رسالة جامعية من ${num(UNIS.length)} جامعة عربية: بحث فوري في العنوان والباحث والجامعة والكلية والمشرف، ورابط مباشر لملف كل رسالة من المصدر.`,
  canonical: BASE + '/', rel: '', jsonld: homeJson,
  extra: `<script type="module" src="assets/js/search.js?v=${ASSET_V}"></script><script type="module" src="assets/js/families.js?v=${ASSET_V}"></script><script type="module" src="assets/js/picks.js?v=${ASSET_V}"></script>`,
}) + header('', '') + `
<main>
  ${heroBlock('index.html', 'ابحث بعنوان الرسالة أو المؤلف أو الجامعة...')}

  <section class="picks" id="picks" hidden aria-label="أحدث الإضافات">
    <div class="wrap">
      <div class="picks-grid">
        <div class="picks-group" id="picks-books"><h3>أحدث ما أضفناه في الكتب</h3><ol class="cards"></ol></div>
        <div class="picks-group" id="picks-theses"><h3>أحدث ما أضفناه في الرسائل العلمية</h3><ol class="cards"></ol></div>
        <div class="picks-group" id="picks-articles"><h3>أحدث ما أضفناه في المقالات العلمية</h3><ol class="cards"></ol></div>
        <div class="picks-group" id="picks-magazines"><h3>أحدث ما أضفناه في المجلات العلمية</h3><ol class="cards"></ol></div>
      </div>
    </div>
  </section>

  <section class="results-section" id="results" aria-live="polite" hidden>
    <div class="wrap">
      <div class="section-head">
        <div><h2 id="res-title">أحدث ما في الفهرست</h2><p id="res-sub">سجلات حقيقية من قواعد البيانات الجامعية، الأحدث أولًا.</p></div>
        <a class="text-link" href="isced.html">تصفح كل التخصصات ←</a>
      </div>
      <div class="fam-row" id="families" hidden></div>
      <div class="filters" id="filters" hidden></div>
      <div class="loading-bar" id="loadbar"><i></i></div>
      <div class="result-top"><span id="res-count"></span><span class="res-time" id="res-time"></span></div>
      <ol class="cards" id="res-list">${latest.map(r => recordCard(r)).join('')}</ol>
      <div class="more-wrap"><button class="res-more" id="res-more" style="display:none" type="button">المزيد</button></div>
    </div>
  </section>

  <section class="section" id="topics">
    <div class="wrap">
      <div class="section-head">
        <div><h2>اكتشف حسب التخصص</h2><p>مجالات التصنيف الدولي ISCED-F 2013.</p></div>
        <a class="text-link" href="isced.html">كل التخصصات (${num(Object.keys(ISCED_B).length)}) ←</a>
      </div>
      <div class="topics">${Object.keys(ISCED_B).map(b => `<a class="topic" href="isced/${b}.html"><div class="symbol" aria-hidden="true">${b}</div><strong>${esc(ISCED_B[b])}</strong><small>${num(ISCED_BCOUNT(b))} سجل</small></a>`).join('')}</div>
    </div>
  </section>

  <noscript><div class="wrap" style="padding-bottom:40px"><div class="note-box"><p><strong>البحث محتاج جافاسكربت مفعّل.</strong> تقدر توصل للرسائل من <a href="isced.html">صفحة التخصصات</a> أو <a href="universities.html">صفحة الجامعات</a>.</p></div></div></noscript>
</main>
` + footer('');
write('index.html', home);

/* ---------- record shards + redirect stubs + single thesis page ---------- */
fs.rmSync(path.join(ROOT, 'thesis'), { recursive: true, force: true });
fs.mkdirSync(path.join(ROOT, 'thesis'), { recursive: true });
fs.rmSync(path.join(ROOT, 'data', 'rec'), { recursive: true, force: true });
fs.mkdirSync(path.join(ROOT, 'data', 'rec'), { recursive: true });
const SHARDS = 256;
const hashId = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100003; return h % SHARDS; };
const shardData = Array.from({ length: SHARDS }, () => ({}));
let thesisCount = 0;
for (const r of RECS) {
  const tl = r.topicLinks[0] || null;
  shardData[hashId(r.id)][r.id] = [r.title, r.titleEn || '', r.author || '', r.supervisors.join('، '), r.collegeAr || '', canonUni(r.university), r.year || '', r.degLabel || '', r.langLabel, r.language === 'en' ? 1 : 0, r.subjects.slice(0, 6).join(' · '), tl ? tl.slug : (r.topic || 'other'), tl ? tl.name : 'مواضيع أخرى', r.sourceName, r.urlHref || '', r.fileHref || '', r.handle || '', (UNI_META.get(canonUni(r.university)) || {}).url || '', r.source || ''];
  const u = `../thesis.html?id=${encodeURIComponent(r.id)}`;
  const stubTitle = esc(trim(r.title, 60));
  fs.writeFileSync(path.join(ROOT, 'thesis', `${r.id}.html`), `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${stubTitle}</title><link rel="canonical" href="${r.urlCanon}"><meta http-equiv="refresh" content="0;url=${u}"></head><body><p><a href="${u}">${stubTitle}</a></p></body></html>`);
  thesisCount++;
}
for (let n = 0; n < SHARDS; n++) fs.writeFileSync(path.join(ROOT, 'data', 'rec', `${n}.json`), JSON.stringify(shardData[n]));

const TP_SCRIPT = `(function(){
  var SHARDS = ${SHARDS};
  function hashId(s){ var h=0; for(var i=0;i<s.length;i++){ h=(h*31+s.charCodeAt(i))%100003; } return h%SHARDS; }
  function loadGz(url){
    function plain(){ return fetch(url).then(function(r){ if(!r.ok) return null; return r.text().then(function(t){ try{ return JSON.parse(t); }catch(e){ return null; } }); }); }
    if (typeof DecompressionStream === 'undefined') return plain();
    return fetch(url + '.gz').then(function(r){
      if (!r.ok) return plain();
      return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text().then(function(t){ return JSON.parse(t); }).catch(plain);
    }).catch(plain);
  }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function trim(s,n){ s=String(s||'').replace(/\\s+/g,' ').trim(); return s.length<=n?s:s.slice(0,n).replace(/[\\s،,.:;]+$/,'')+'…'; }
  var box=document.getElementById('tp');
  var id=new URLSearchParams(location.search).get('id');
  if(!id){ box.innerHTML='<div class="dead-note">الرابط ناقص. <a href="index.html">ارجع للبحث</a>.</div>'; return; }
  loadGz('data/rec/'+hashId(id)+'.json').then(function(sh){
    var d=sh[id];
    if(!d){ box.innerHTML='<div class="dead-note">الرسالة مش موجودة في الفهرست. <a href="index.html">ابحث من جديد</a>.</div>'; return; }
    var title=d[0], titleEn=d[1], author=d[2], sup=d[3], college=d[4], uni=d[5], year=d[6], deg=d[7], lang=d[8], isEn=d[9], subs=d[10], tSlug=d[11], tName=d[12], srcName=d[13], src=d[14], dl=d[15], handle=d[16], uniUrl=d[17], srcKey=d[18]||'';
    var canon='https://osamafwz.github.io/alfihrist/thesis.html?id='+encodeURIComponent(id);
    var citation=(author||'')+(year?' ('+year+').':'.')+' '+title+(deg?' [رسالة '+deg+'، '+uni+'].':' [رسالة جامعية، '+uni+'].')+' '+canon;
    var h='';
    h+='<nav class="crumbs"><a href="index.html">الفهرست</a><span class="sep">/</span><a href="topic/'+esc(tSlug)+'.html">'+esc(tName)+'</a>'+(uniUrl?'<span class="sep">/</span><a href="'+esc(uniUrl)+'">'+esc(uni)+'</a>':'')+'<span class="sep">/</span><span class="here">'+esc(trim(title,42))+'</span></nav>';
    h+='<article class="detail-card">';
    h+='<p class="detail-kicker">سجل أكاديمي · '+esc(id)+'</p>';
    h+='<h1 dir="auto">'+esc(title)+'</h1>';
    h+='<div class="tags"><span class="tag">'+esc(tName)+'</span>'+(deg?'<span class="tag gold">'+esc(deg)+'</span>':'')+(year?'<span class="tag gold">'+esc(year)+'</span>':'')+'<span class="tag">'+esc(lang)+'</span></div>';
    if(titleEn && titleEn!==title) h+='<p class="english">'+esc(titleEn)+'</p>';
    h+='<div class="detail-actions">';
    h+= '<span id="dl-slot">'+(dl? '<a class="action" href="'+esc(dl)+'" target="_blank" rel="noopener" download>حمّل PDF</a>' : '')+'</span>';
    if(srcName) h+= '<span class="src-chip">مصدر الملف: <b><bdi>'+esc(srcName)+'</bdi></b></span>';
    h+= src? '<a class="action secondary" href="'+esc(src)+'" target="_blank" rel="noopener">↗ صفحة المصدر</a>' : '';
    h+='<button class="action secondary" type="button" data-copy="cite-text">نسخ الاقتباس</button></div>';
    if(srcKey==='asu' && dl.slice(-4).toLowerCase()==='.pdf') h+='<p class="preview-note">معاينة: أول ١٥ صفحة</p>';
    h+='<div class="section-head"><div><h2>بيانات الرسالة</h2><p>المعلومات الواردة في السجل الأصلي.</p></div></div>';
    h+='<div class="info-grid">';
    h+='<div class="info"><small>الباحث</small><strong>'+esc(author||'غير مذكور')+'</strong></div>';
    h+='<div class="info"><small>المشرف</small><strong>'+esc(sup||'غير مذكور')+'</strong></div>';
    h+='<div class="info"><small>الجامعة</small><strong>'+esc(uni||'غير محددة')+'</strong></div>';
    h+='<div class="info"><small>الكلية / القسم</small><strong>'+esc(college||'غير محددة في المصدر')+'</strong></div>';
    h+='<div class="info"><small>السنة</small><strong>'+esc(year||'غير محددة')+'</strong></div>';
    h+='<div class="info"><small>الدرجة العلمية</small><strong>'+esc(deg||'غير محددة في المصدر')+'</strong></div>';
    h+='<div class="info"><small>لغة الرسالة</small><strong>'+esc(lang)+'</strong></div>';
    h+='<div class="info"><small>التخصص</small><strong><a href="topic/'+esc(tSlug)+'.html">'+esc(tName)+'</a></strong></div>';
    h+='<div class="info"><small>مستودع المصدر</small><strong>'+esc(srcName)+'</strong></div>';
    h+='<div class="info"><small>معرّف السجل</small><strong dir="ltr" style="display:block;text-align:right">'+esc(handle||id)+'</strong></div>';
    if(subs) h+='<div class="info" style="grid-column:1/-1"><small>موضوعات من المصدر</small><strong>'+esc(subs)+'</strong></div>';
    h+='</div>';
    h+='<p class="detail-source">رابط المصدر: '+(src?'<a href="'+esc(src)+'" target="_blank" rel="noopener">فتح السجل الجامعي ↗</a>':'غير متاح')+'. النص الكامل والملف على مسؤولية المستودع الأصلي. <a href="contact.html">بلّغ عن خطأ في البيانات</a>.</p>';
    h+='</article>';
    h+='<section class="section" id="abs-sec" style="display:none"><h2>الملخص</h2><p class="abstract" dir="auto" id="abs"></p></section>';
    h+='<section class="section" id="simsec" style="display:none"><h2>رسائل قريبة في الموضوع</h2><ul class="similar" id="sim"></ul></section>';
    h+='<section class="section" id="cite-sec"><h2>الاقتباس</h2><div class="cite"><p id="cite-text">'+esc(citation)+'</p><button class="action" type="button" data-copy="cite-text">نسخ الاقتباس</button></div></section>';
    box.innerHTML=h;
    document.title=trim(title,70)+' · الفهرست';
    var ld={'@context':'https://schema.org','@type':'Thesis',name:title,url:canon,inLanguage:(isEn?'en':'ar'),identifier:(handle||id)};
    if(author) ld.author={'@type':'Person',name:author};
    if(uni) ld.publisher={'@type':'Organization',name:uni};
    if(year) ld.datePublished=String(year);
    if(deg) ld.inSupportOf=deg;
    if(subs) ld.about=subs.split(' · ').filter(Boolean);
    var ldJson=JSON.stringify(ld);
    ldJson=ldJson.split('<').join(String.fromCharCode(92)+'u003c');
    var ldEl=document.createElement('script'); ldEl.type='application/ld+json'; ldEl.textContent=ldJson;
    document.head.appendChild(ldEl);
    fetch('data/down-sources.json').then(function(r){ return r.ok? r.json() : {}; }).then(function(m){
      var note=m[srcKey];
      if(!note || !dl) return;
      var slot=document.getElementById('dl-slot');
      if(!slot) return;
      slot.innerHTML='<span class="action off" title="'+esc(note.note||'')+'">الملف غير متاح مؤقتًا من المستودع</span>';
    }).catch(function(){});
    function loadGz(url){
      return fetch(url+'.gz').then(function(r){ if(!r.ok) throw new Error('nogz'); return r.arrayBuffer(); }).then(function(buf){
        if(typeof DecompressionStream==='undefined') return null;
        var st=new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
        return new Response(st).text().then(function(t){ return JSON.parse(t); });
      }).catch(function(){ return fetch(url).then(function(r){ return r.ok? r.json(): null; }); });
    }
    function fetchJSONGz(url){
      return fetch(url).then(function(r){
        if(!r.ok) throw new Error('http');
        return r.arrayBuffer();
      }).then(function(buf){
        var u8=new Uint8Array(buf);
        var gz=u8.length>2 && u8[0]===0x1f && u8[1]===0x8b;
        if(!gz) return JSON.parse(new TextDecoder('utf-8').decode(u8));
        if(typeof DecompressionStream==='undefined') return null;
        var st=new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
        return new Response(st).text().then(function(t){ return JSON.parse(t); });
      });
    }
    loadGz('data/abs/'+hashId(id)+'.json').then(function(ab){
      var txt=ab[id];
      if(!txt) return;
      document.getElementById('abs').textContent=txt;
      document.getElementById('abs-sec').style.display='';
    }).catch(function(){});
    loadGz('data/sim/'+hashId(id)+'.json').then(function(sm){
      var list=(sm&&sm[id])||[];
      if(!list.length) return;
      document.getElementById('simsec').style.display='';
      document.getElementById('sim').innerHTML=list.map(function(o){
        return '<li><a href="thesis.html?id='+encodeURIComponent(o[0])+'">'+esc(trim(o[1],95))+'</a><span class="m">'+esc(o[2])+' · '+esc(o[3])+' · '+esc(o[4])+'</span></li>';
      }).join('');
    }).catch(function(){});
  }).catch(function(){ box.innerHTML='<div class="dead-note">مش قادرين نحمّل بيانات الرسالة. جرّب تحديث الصفحة.</div>'; });
})();`;

const THESIS_SKELETON = `<div class="detail-card">
  <div class="skel skel-line" style="width:120px;height:12px"></div>
  <div class="skel skel-line" style="width:88%;height:30px;margin:18px 0"></div>
  <div class="skel skel-line" style="width:62%;height:30px"></div>
  <div class="tags" style="margin-top:20px"><span class="skel" style="width:96px;height:22px"></span><span class="skel" style="width:64px;height:22px"></span><span class="skel" style="width:70px;height:22px"></span></div>
  <div class="skel skel-line" style="width:70%;height:14px;margin-top:26px"></div>
  <div class="detail-actions"><span class="skel" style="width:190px;height:44px"></span><span class="skel" style="width:130px;height:44px"></span></div>
  <div class="skel skel-line" style="width:100%;height:14px"></div>
  <div class="skel skel-line" style="width:94%;height:14px"></div>
  <div class="skel skel-line" style="width:76%;height:14px"></div>
</div>
<p class="page-sub" style="margin-top:14px">جارٍ تحميل بيانات الرسالة…</p>`;

const thesisShell = head({
  title: 'صفحة الرسالة',
  desc: 'صفحة رسالة جامعية في الفهرست: العنوان والباحث والمشرف والجامعة وزر تحميل ملف PDF المباشر من المستودع.',
  canonical: BASE + '/thesis.html', rel: '', ogType: 'article',
}) + header('', '') + `
<main class="wrap page narrow" id="tp">${THESIS_SKELETON}</main>
` + footer('');
write('thesis.html', thesisShell.replace('</body>', `<script>${TP_SCRIPT}</script>\n</body>`));

/* ---------- topic pages (paginated) ---------- */
fs.rmSync(path.join(ROOT, 'topic'), { recursive: true, force: true });
fs.mkdirSync(path.join(ROOT, 'topic'), { recursive: true });
let topicPages = 0;
const pageUrls = [];
const orderRecords = rows => [...rows].sort((a, b) => arFirst(a, b) || (b.year || 0) - (a.year || 0) || a.title.localeCompare(b.title));
for (const t of topics) {
  // صفحات التخصصات القديمة بقت تحويل على مجال ISCED المقابل (روابط قديمة ما تتكسرش)
  const target = TOPIC_REDIRECT[t.slug] ? `../isced/${TOPIC_REDIRECT[t.slug]}.html` : '../isced.html';
  const pages = Math.ceil(t.records.length / PER_PAGE);
  for (let p = 1; p <= pages; p++) {
    const file = p === 1 ? `topic/${t.slug}.html` : `topic/${t.slug}-${p}.html`;
    const canon = `${BASE}/${file}`;
    const abs = target.replace('../', BASE + '/');
    write(file, `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(t.name)} · الفهرست</title><link rel="canonical" href="${abs}"><meta http-equiv="refresh" content="0;url=${target}"><meta name="robots" content="noindex"></head><body><p><a href="${target}">${esc(t.name)} — تصنيف الموضوعات ISCED-F 2013</a></p></body></html>`);
    topicPages++;
  }
}
if (false) for (const t of topics) {
  const rows = orderRecords(t.records);
  const pages = Math.ceil(rows.length / PER_PAGE);
  const hrefOf = n => (n === 1 ? `${t.slug}.html` : `${t.slug}-${n}.html`);
  for (let p = 1; p <= pages; p++) {
    const chunk = rows.slice((p - 1) * PER_PAGE, p * PER_PAGE);
    const file = p === 1 ? `topic/${t.slug}.html` : `topic/${t.slug}-${p}.html`;
    const canon = `${BASE}/${file}`;
    const title = p === 1 ? t.name : `${t.name} · صفحة ${num(p)}`;
    const prev = p === 1 ? null : hrefOf(p - 1);
    const next = p === pages ? null : hrefOf(p + 1);
    const html = head({
      title, desc: `${num(rows.length)} رسالة جامعية في تخصص ${t.name}${p > 1 ? ` (صفحة ${num(p)})` : ''}، من ${num(UNIS.length)} جامعة عربية، مع رابط مباشر للنص الكامل.`,
      canonical: canon, rel: '../',
      jsonld: JSON.stringify({ '@context': 'https://schema.org', '@type': 'CollectionPage', name: t.name, inLanguage: 'ar', url: canon, isPartOf: { '@type': 'WebSite', name: 'الفهرست', url: BASE + '/' } }),
      extra: (prev ? `<link rel="prev" href="${BASE}/topic/${prev}">` : '') + (next ? `<link rel="next" href="${BASE}/topic/${next}">` : ''),
    }) + header('../', 'topics.html') + `
<main class="wrap page">
  <nav class="crumbs"><a href="../index.html">الفهرست</a><span class="sep">/</span><a href="../topics.html">التخصصات</a><span class="sep">/</span><span class="here">${esc(t.name)}</span></nav>
  <h1 class="page-title">${esc(t.name)}</h1>
  <p class="page-sub">${num(rows.length)} رسالة في هذا التخصص (${num(t.records.filter(r => !r.language || r.language === 'ar').length)} عربي و${num(t.records.filter(r => r.language && r.language !== 'ar').length)} لغات أخرى). الترتيب: العربي أولًا ثم اللغات الأخرى، من الأحدث${pages > 1 ? ` · صفحة ${num(p)} من ${num(pages)}` : ''}.</p>
  <ol class="cards">${chunk.map(r => recordCard(r, '../')).join('')}</ol>
  ${pager(p, pages, hrefOf)}
  <p style="margin-top:26px"><a class="text-link" href="../topics.html">كل التخصصات ←</a></p>
</main>
` + footer('../');
    write(file, html);
    topicPages++;
    pageUrls.push([file, '0.6']);
  }
}

/* ---------- university pages (paginated) ---------- */
fs.rmSync(path.join(ROOT, 'uni'), { recursive: true, force: true });
fs.mkdirSync(path.join(ROOT, 'uni'), { recursive: true });
let uniPages = 0;
const UNI_RECS = new Map();
for (const r of RECS) { const u = canonUni(r.university); if (!UNI_RECS.has(u)) UNI_RECS.set(u, []); UNI_RECS.get(u).push(r); }
for (const [name, meta] of UNI_META) {
  const rows = orderRecords(UNI_RECS.get(name) || []);
  const pages = Math.ceil(rows.length / PER_PAGE);
  // الملفات بتتكتب جوه uni/ (base)، واللينك من داخل الصفحة لازم يكون نسبي (fileBase)
  const base = meta.url.replace(/\.html$/, '');
  const fileBase = base.replace(/^uni\//, '');
  const hrefOf = n => (n === 1 ? `${fileBase}.html` : `${fileBase}-${n}.html`);
  // روابط head (prev/next) لازم تكون مطلقة بمسار uni/
  const absHrefOf = n => (n === 1 ? `${base}.html` : `${base}-${n}.html`);
  const yrs = rows.map(r => Number(r.year)).filter(y => y > 1900).sort((a, b) => a - b);
  const span = yrs.length ? `${yrs[0]}–${yrs[yrs.length - 1]}` : '';
  for (let p = 1; p <= pages; p++) {
    const chunk = rows.slice((p - 1) * PER_PAGE, p * PER_PAGE);
    const file = p === 1 ? meta.url : `${base}-${p}.html`;
    const canon = `${BASE}/${encodeURI(file)}`;
    const title = p === 1 ? name : `${name} · صفحة ${num(p)}`;
    const html = head({
      title,
      desc: `${num(rows.length)} رسالة جامعية من ${name}${p > 1 ? ` (صفحة ${num(p)})` : ''} في الفهرست، مع رابط مباشر لكل ملف من مستودع الجامعة.`,
      canonical: canon, rel: '../',
      jsonld: JSON.stringify({ '@context': 'https://schema.org', '@type': 'CollectionPage', name, inLanguage: 'ar', url: canon, isPartOf: { '@type': 'WebSite', name: 'الفهرست', url: BASE + '/' } }),
      extra: (p > 1 ? `<link rel="prev" href="${BASE}/${encodeURI(absHrefOf(p - 1))}">` : '') + (p < pages ? `<link rel="next" href="${BASE}/${encodeURI(absHrefOf(p + 1))}">` : ''),
    }) + header('../', 'universities.html') + `
<main class="wrap page">
  <nav class="crumbs"><a href="../index.html">الفهرست</a><span class="sep">/</span><a href="../universities.html">الجامعات</a><span class="sep">/</span><span class="here">${esc(name)}</span></nav>
  <h1 class="page-title">${esc(name)}</h1>
  <p class="page-sub">${num(rows.length)} رسالة في الفهرست${span ? ` بين ${esc(span)}` : ''}${pages > 1 ? ` · صفحة ${num(p)} من ${num(pages)}` : ''}. كل سجل بيربطك بملف الرسالة على مستودع الجامعة.</p>
  <ol class="cards">${chunk.map(r => recordCard(r, '../')).join('')}</ol>
  ${pager(p, pages, hrefOf)}
  <p style="margin-top:26px"><a class="text-link" href="../universities.html">كل الجامعات ←</a></p>
</main>
` + footer('../');
    write(file, html);
    uniPages++;
    pageUrls.push([file, '0.6']);
  }
}

/* ---------- topics index ---------- */
const topicsHtml = head({
  title: 'التخصصات', desc: `تصفح ${num(RECS.length)} رسالة جامعية بالتخصص: ${topics.slice(0, 6).map(t => t.name).join('، ')}.`,
  canonical: `${BASE}/topics.html`, rel: '',
}) + header('', 'topics.html') + `
<main class="wrap page">
  <nav class="crumbs"><a href="index.html">الفهرست</a><span class="sep">/</span><span class="here">التخصصات</span></nav>
  <h1 class="page-title">تصفح حسب التخصص</h1>
  <p class="page-sub">${num(RECS.length)} رسالة موزعة على ${num(topics.length)} تخصصًا، مأخوذة من الكليات والأقسام والتصنيفات الموجودة في المستودعات نفسها.</p>
  <div class="topics big">${topics.map(t => `<a class="topic" href="${t.url}"><div class="symbol" aria-hidden="true">${t.icon}</div><strong>${esc(t.name)}</strong><small>${num(t.count)} رسالة</small></a>`).join('')}</div>
  <div class="section-head" style="margin-top:44px"><div><h2>حسب الجامعة</h2><p>${num(UNIS.length)} جامعة ومصدرًا في الفهرست.</p></div><a class="text-link" href="universities.html">كل الجامعات ←</a></div>
  <div class="topics big">${UNIS.slice(0, 24).map(([u, n]) => { const m = UNI_META.get(u); return `<a class="topic" href="${encodeURI(m.url)}"><div class="symbol" aria-hidden="true">⌂</div><strong>${esc(trim(u, 34))}</strong><small>${num(n)} رسالة</small></a>`; }).join('')}</div>
</main>
` + footer('');
write('topics.html', `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>التخصصات · الفهرست</title><link rel="canonical" href="${BASE}/isced.html"><meta http-equiv="refresh" content="0;url=isced.html"><meta name="robots" content="noindex"></head><body><p><a href="isced.html">تصنيف الموضوعات ISCED-F 2013</a></p></body></html>`);

/* ---------- universities index ---------- */
const universitiesHtml = head({
  title: 'الجامعات', desc: `تصفح ${num(RECS.length)} رسالة جامعية حسب الجامعة: ${num(UNIS.length)} جامعة ومصدرًا في الفهرست.`,
  canonical: `${BASE}/universities.html`, rel: '',
}) + header('', 'universities.html') + `
<main class="wrap page">
  <nav class="crumbs"><a href="index.html">الفهرست</a><span class="sep">/</span><span class="here">الجامعات</span></nav>
  <h1 class="page-title">تصفح حسب الجامعة</h1>
  <p class="page-sub">${num(UNIS.length)} جامعة ومصدرًا، ${num(RECS.length)} رسالة. كل جامعة لها صفحة بكل رسائلها في الفهرست.</p>
  <ol class="list uni-list">${UNIS.map(([u, n]) => { const m = UNI_META.get(u); return `<li><a class="uni-row" href="${encodeURI(m.url)}"><span class="uni-name">${esc(u)}</span><span class="tag">${num(n)} رسالة</span></a></li>`; }).join('')}</ol>
</main>
` + footer('');
write('universities.html', universitiesHtml);

/* ---------- about ---------- */
const aboutHtml = head({
  title: 'عن الفهرست', desc: `عن الفهرست: فهرس مفتوح لـ${num(RECS.length)} رسالة جامعية من ${num(UNIS.length)} جامعة، بروابط مباشرة لملفات الرسائل من المصدر، بدون تسجيل أو دفع.`,
  canonical: `${BASE}/about.html`, rel: '',
}) + header('', 'about.html') + `
<main class="wrap page narrow">
  <nav class="crumbs"><a href="index.html">الفهرست</a><span class="sep">/</span><span class="here">عن الفهرست</span></nav>
  <h1 class="page-title">عن الفهرست</h1>
  <p class="page-sub">${esc(SLOGAN)}</p>
  <div class="prose">
    <h2>إيه اللي في الفهرست</h2>
    <p>${num(RECS.length)} سجل رسالة جامعية (ماجستير ودكتوراه) من ${num(UNIS.length)} جامعة عربية، ${num(LANG_COUNT.ar)} بالعربية و${num(LANG_COUNT.en)} بالإنجليزية. كل سجل فيه العنوان والباحث والمشرف والجامعة والكلية والسنة والدرجة واللغة، ورابط مباشر لملف الرسالة في مستودع جامعتها.</p>
    <h2>من فين جات البيانات</h2>
    <p>كل السجلات مسحوبة من مستودعات جامعية مفتوحة الوصول عبر بروتوكول OAI-PMH أو واجهة DSpace العامة، ومن فهرس الرسائل العربية القديم اللي كان بيجمع مستودعات تانية. مفيش ملفات رسائل مستضافة هنا: زرار «فتح ملف الرسالة» بيوديك للملف عند الجامعة، والملف هناك على مسؤولية المستودع الأصلي.</p>
    <h2>التخصصات</h2>
    <p>التقسيم لـ${num(topics.length)} تخصصًا مبني على الكليات والأقسام والتصنيفات الموجودة فعلاً في المستودعات، مش على كلمات مفتاحية مخترعة. صفحة كل رسالة بتعرض الكلية/القسم زي ما هو مكتوب في المصدر، ولو المصدر مش ذاكره بنسيبها «غير محددة».</p>
    <h2>البحث</h2>
    <p>البحث بيشتغل في المتصفح نفسه على فهرس مبني مسبقًا، بيفهم التشكيل والهمزات والتاء المربوطة والألف المقصورة، وبيدور في العنوان والموضوعات والباحث والمشرف والجامعة والكلية والسنة، عربي وإنجليزي، من غير تسجيل ولا إعلانات. الفلاتر كلها بتتحفظ في الرابط، فتقدر تشارك نتيجة بحث أو ترجع ليها بعدين.</p>
    <h2>الملخصات</h2>
    <p>الملخص بيظهر في صفحة الرسالة لو المستودع الأصلي بيوفّره. مش كل المستودعات بتوفر ملخصات، والسجلات اللي من غير ملخص بتظهر من غير القسم ده بدل ما نكتب حاجة من عندنا.</p>
  </div>
</main>
` + footer('');
write('about.html', aboutHtml);

/* ---------- contact ---------- */
const contactHtml = head({
  title: 'تواصل', desc: 'تواصل مع الفهرست: بلاغ عن خطأ في البيانات، أو اقتراح مستودع جديد، أو أي ملاحظة.',
  canonical: `${BASE}/contact.html`, rel: '',
}) + header('', 'contact.html') + `
<main class="wrap page narrow">
  <nav class="crumbs"><a href="index.html">الفهرست</a><span class="sep">/</span><span class="here">تواصل</span></nav>
  <h1 class="page-title">تواصل</h1>
  <p class="page-sub">الفهرست مشروع فردي مستقل، ومفتوح لأي ملاحظة.</p>
  <div class="contact-box">
    <p style="margin:0 0 14px"><strong>الإيميل</strong></p>
    <a class="action" href="mailto:osamafwz@gmail.com?subject=%D8%A7%D9%84%D9%81%D9%87%D8%B1%D8%B3%D8%AA">osamafwz@gmail.com</a>
    <p class="hint">لو البلاغ عن رسالة موجودة، حط رقم السجل أو رابط صفحتها.</p>
  </div>
</main>
` + footer('');
write('contact.html', contactHtml);

/* ---------- 404 ---------- */
const notFound = head({
  title: 'الصفحة غير موجودة', desc: 'الصفحة اللي بتدور عليها مش موجودة في الفهرست.',
  canonical: `${BASE}/404.html`, rel: '',
  extra: `<base href="${BASE}/">`,
}) + header('', '') + `
<main class="wrap page narrow"><h1 class="page-title">الصفحة غير موجودة</h1>
<p class="page-sub">الرابط ده مش موجود. جرّب البحث من <a href="index.html">الصفحة الرئيسية</a> أو تصفح <a href="topics.html">التخصصات</a> أو <a href="universities.html">الجامعات</a>.</p></main>
` + footer('');
write('404.html', notFound);

/* ---------- search index ---------- */
const idxDir = path.join(ROOT, 'search/idx');
const docsDir = path.join(ROOT, 'search/docs');
fs.rmSync(path.join(ROOT, 'search'), { recursive: true, force: true });
fs.mkdirSync(idxDir, { recursive: true });
fs.mkdirSync(docsDir, { recursive: true });
const MASK = { title: 1, author: 2, supervisor: 4, subjects: 8, college: 16, abstract: 32, year: 64 };
const pre = new Map();
const addField = (text, field, docId) => {
  for (const tok of indexTokens(text)) {
    const k = shardKey(tok);
    let b = pre.get(k);
    if (!b) { b = {}; pre.set(k, b); }
    if (!b[tok]) b[tok] = {};
    b[tok][docId] = (b[tok][docId] || 0) | MASK[field];
  }
};
const DOC_SHARDS = 512;
const docShards = Array.from({ length: DOC_SHARDS }, () => ({}));
const topicIdx = new Map(topics.map((t, n) => [t.slug, n]));
// mask layout: 0-6 fields · 7 lang=en · 8 deg=ma · 9 deg=phd · 10-13 topic · 14-20 year · 21-28 university id
const docBits = RECS.map(r => {
  let m = (r.language === 'en' ? 128 : 0) | (r.degree === 'ma' ? 256 : r.degree === 'phd' ? 512 : 0);
  m |= ((topicIdx.get(r.topic) ?? 14) + 1) << 10;
  m |= (((r.year || 1970) - 1970) & 127) << 14;
  m |= (UNI_ID.get(canonUni(r.university)) || 0) << 21;
  return m;
});
for (const r of RECS) {
  addField(r.title + ' ' + (r.titleEn || ''), 'title', r.i);
  addField(r.author, 'author', r.i);
  addField(r.supervisors.join(' '), 'supervisor', r.i);
  addField(r.subjects.join(' '), 'subjects', r.i);
  addField([r.college, r.university].join(' '), 'college', r.i);
  addField(r.year, 'year', r.i);
  docShards[r.i % DOC_SHARDS][r.i] = [r.title, r.author, r.collegeAr || '', r.year, r.degLabel, r.language, canonUni(r.university), r.url, r.subjects.slice(0, 6).join(' · '), r.topicLinks[0] ? r.topicLinks[0].name : 'مواضيع أخرى', r.langLabel];
}
const LIMIT = 220 * 1024;
const keyOf = new Map();
const sizeOf = (b) => Buffer.byteLength(JSON.stringify(b));
for (const [k, b] of pre) for (const tok in b) keyOf.set(tok, k);
const split = [];
for (let depth = 2; depth < 6; depth++) {
  const groups2 = new Map();
  for (const [tok, k] of keyOf) {
    if (k.length !== depth) continue;
    if (!groups2.has(k)) groups2.set(k, {});
    groups2.get(k)[tok] = pre.get(tok.slice(0, 2))[tok];
  }
  let changed = false;
  for (const [k, b] of groups2) {
    if (sizeOf(b) <= LIMIT) continue;
    const deeper = depth + 1;
    split.push([k, deeper]);
    for (const tok in b) keyOf.set(tok, tok.length <= deeper ? tok : tok.slice(0, deeper));
    changed = true;
  }
  if (!changed) break;
}
const buckets = new Map();
for (const [k2, b] of pre) for (const tok in b) {
  const k = keyOf.get(tok) || k2;
  if (!buckets.has(k)) buckets.set(k, {});
  buckets.get(k)[tok] = b[tok];
}
pre.clear();
split.sort((a, b) => b[0].length - a[0].length);
for (const b of buckets.values()) for (const tok in b) {
  const post = b[tok];
  for (const d in post) post[d] |= docBits[d];
}
let idxBytes = 0, maxShard = 0, maxKey = '';
for (const [k, b] of buckets) {
  const json = JSON.stringify(b);
  const n = Buffer.byteLength(json);
  idxBytes += n;
  if (n > maxShard) { maxShard = n; maxKey = k; }
  fs.writeFileSync(path.join(idxDir, `${shardFile(k)}.json`), json);
}
let docBytes = 0;
docShards.forEach((s, n) => {
  const json = JSON.stringify(s);
  docBytes += Buffer.byteLength(json);
  fs.writeFileSync(path.join(docsDir, `${n}.json`), json);
});
const manifest = {
  count: RECS.length, built: BUILD_DATE, docShards: DOC_SHARDS, keys: [...buckets.keys()], split,
  topics: topics.map(t => ({ name: t.name, slug: t.slug, count: t.count })),
  unis: UNIS.map(([name, count]) => [name, count, encodeURI(UNI_META.get(name).url)]),
  years: YEARS,
  stats: { tokens: [...buckets.values()].reduce((a, b) => a + Object.keys(b).length, 0), indexBytes: idxBytes, docBytes, maxShard, maxKey },
};
fs.writeFileSync(path.join(ROOT, 'search/manifest.json'), JSON.stringify(manifest));

/* ---------- صفحات تصنيف ISCED-F 2013 ---------- */
try {
  const ISCED = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'isced.json'), 'utf8'));
  const B = ISCED.taxonomy.broad, N = ISCED.taxonomy.narrow, D = ISCED.taxonomy.detail;
  const by = { theses: ISCED.counts.theses.by_code, books: ISCED.counts.books.by_code, articles: ISCED.counts.articles.by_code };
  const exact = code => (by.theses[code] || 0) + (by.books[code] || 0) + (by.articles[code] || 0);
  const prefix = pre => {
    let t = 0, b = 0, a = 0;
    for (const [c, n] of Object.entries(by.theses)) if (c && c.startsWith(pre)) t += n;
    for (const [c, n] of Object.entries(by.books)) if (c && c.startsWith(pre)) b += n;
    for (const [c, n] of Object.entries(by.articles)) if (c && c.startsWith(pre)) a += n;
    return { t, b, a, total: t + b + a };
  };
  const UN = { t: by.theses[''] || 0, b: by.books[''] || 0, a: by.articles[''] || 0 };
  const rowLine = (c, name, base = 'isced/', cls = '') => {
    const s = prefix(c);
    const lvl = c.length >= 4 ? 'isced-leaf' : c.length === 3 ? 'isced-child' : 'isced-broad';
    const cl = cls || lvl;
    return `<tr class="${cl}"><td><a href="${base + c + '.html'}"><code>${c}</code> ${esc(name)}</a></td><td>${num(s.t)}</td><td>${num(s.b)}</td><td>${num(s.a)}</td><td><b>${num(s.total)}</b></td></tr>`;
  };
  const tableHead = '<tr><th>المجال والكود</th><th>رسائل</th><th>كتب</th><th>مقالات</th><th>الإجمالي</th></tr>';
  const idx = Object.keys(B).map(b => {
    const s = prefix(b);
    const kids = Object.keys(N).filter(n => n.startsWith(b));
    return `<tr class="isced-broad"><td><a href="isced/${b}.html"><code>${b}</code> ${esc(B[b])}</a></td><td>${num(s.t)}</td><td>${num(s.b)}</td><td>${num(s.a)}</td><td><b>${num(s.total)}</b></td></tr>`
      + kids.map(n => rowLine(n, N[n], 'isced/', 'isced-child')).join('');
  }).join('');
  const unTotal = UN.t + UN.b + UN.a;
  const idxHtml = head({
    title: 'تصنيف الموضوعات ISCED-F 2013',
    desc: 'تصنيف موضوعات الفهرست على التصنيف الدولي لمجالات التعليم ISCED-F 2013 بالأسماء والأكواد العربية الرسمية، مع عدد السجلات في كل مجال.',
    canonical: BASE + '/isced.html', rel: '',
    jsonld: JSON.stringify({ '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'تصنيف الموضوعات ISCED-F 2013', url: BASE + '/isced.html', inLanguage: 'ar', isPartOf: { '@type': 'WebSite', name: 'الفهرست', url: BASE + '/' } }),
  }) + header('', '') + heroBlock('index.html', 'ابحث بعنوان الرسالة أو المؤلف أو الجامعة...') + `
<main><section class="wrap" style="padding:28px 0 10px">
  <p class="crumbs"><a href="index.html">الفهرست</a> / <span>تصنيف الموضوعات</span></p>
  <h1>تصنيف الموضوعات — ISCED-F 2013</h1>
  <p class="rescount">الأسماء والأكواد من التصنيف الدولي لمجالات التعليم والتدريب ISCED-F 2013 (الترجمة العربية الرسمية). كل رقم محسوب من السجلات نفسها.</p>
  <table class="isced-table"><thead>${tableHead}</thead><tbody>${idx}
  <tr class="isced-unc"><td><a href="isced/unc.html">غير مصنّف</a></td><td>${num(UN.t)}</td><td>${num(UN.b)}</td><td>${num(UN.a)}</td><td><b>${num(unTotal)}</b></td></tr>
  </tbody></table>
</section></main>
` + footer('');
  write('isced.html', idxHtml);
  const page = (code, name, kind) => {
    const s = code === 'unc' ? { t: UN.t, b: UN.b, a: UN.a, total: unTotal } : prefix(code);
    const kids = kind === 'b' ? Object.keys(N).filter(n => n.startsWith(code) && n !== code)
      : kind === 'n' ? Object.keys(D).filter(d => d.startsWith(code)) : [];
    const kidsTable = kids.length
      ? `<table class="isced-table"><thead>${tableHead}</thead><tbody>${kids.map(k => rowLine(k, kind === 'b' ? N[k] : D[k], '')).join('')}</tbody></table>`
      : '';
    const hasList = fs.existsSync(path.join(ROOT, 'data', 'isced', code + '.json')) || fs.existsSync(path.join(ROOT, 'data', 'isced', code + '.json.gz'));
    const listBlock = hasList
      ? `<h2>سجلات المجال</h2><p class="rescount">المعروض: <span id="isced-shown">0</span></p><ol class="isced-list" id="isced-list"></ol><div class="more-wrap"><button class="res-more" id="isced-more" type="button" style="display:none">المزيد</button></div>`
      : '';
    const html = head({
      title: `${code} ${name}`,
      desc: `${code} ${name} — ${num(s.total)} سجل في الفهرست (${num(s.t)} رسالة، ${num(s.b)} كتاب، ${num(s.a)} مقالة) حسب تصنيف ISCED-F 2013.`,
      canonical: BASE + '/isced/' + code + '.html', rel: '../',
      jsonld: JSON.stringify({ '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${code} ${name}`, url: BASE + '/isced/' + code + '.html', inLanguage: 'ar', numberOfItems: s.total, isPartOf: { '@type': 'WebSite', name: 'الفهرست', url: BASE + '/' } }),
      extra: hasList ? `<script type="module" src="../assets/js/iscedlist.js?v=${ASSET_V}"></script>` : '',
    }) + header('../', '') + `
<main><section class="wrap" style="padding:28px 0 10px" data-code="${code}">
  <p class="crumbs"><a href="../index.html">الفهرست</a> / <a href="../isced.html">تصنيف الموضوعات</a> / <span><code>${code}</code></span></p>
  <h1><code>${code}</code> ${esc(name)}</h1>
  <p class="rescount">${num(s.total)} سجل: ${num(s.t)} رسالة · ${num(s.b)} كتاب · ${num(s.a)} مقالة.</p>
  ${kidsTable}${listBlock}
</section></main>
` + footer('../');
    write('isced/' + code + '.html', html);
  };
  for (const b of Object.keys(B)) page(b, B[b], 'b');
  for (const n of Object.keys(N)) page(n, N[n], 'n');
  for (const d of Object.keys(D)) page(d, D[d], 'd');
  page('unc', 'غير مصنّف', 'd');
} catch (e) { console.error('isced pages failed', e.message); }

/* ---------- robots (sitemap files are written by build/sitemap.mjs) ---------- */
fs.writeFileSync(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml\n`);

console.log(JSON.stringify({
  records: RECS.length, theses: thesisCount, topics: topics.length, topicPages, uniPages, universities: UNIS.length,
  idxFiles: buckets.size, splits: split.length, idxMB: +(idxBytes / 1048576).toFixed(1), maxShardKB: +(maxShard / 1024).toFixed(0), maxKey,
  docMB: +(docBytes / 1048576).toFixed(1),
  tokens: manifest.stats.tokens,
}, null, 1));

// single source of truth for public counts
try {
  fs.writeFileSync(path.join(ROOT, 'data', 'stats.json'), JSON.stringify({
    total: RECS.length,
    languages: LANG_COUNT,
    universities: UNIS.length,
    topics: topics.length,
    updated: new Date().toISOString().slice(0, 10)
  }, null, 1));
} catch (e) { console.error('stats.json failed', e.message); }
