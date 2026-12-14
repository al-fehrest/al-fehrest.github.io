import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { norm, indexTokens, shardKey, shardFile } from '../assets/js/text.js';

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
const PER_PAGE = 50;

const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/theses.json'), 'utf8'));
const topicDefs = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/topics.json'), 'utf8')).topics;
const RECS = data.records;

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n).toLocaleString('en-US');
const trim = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n).replace(/[\s،,.:;]+$/, '') + '…'; };
const DEG = { ma: 'ماجستير', phd: 'دكتوراه', diploma: 'دبلوم عالي' };
const LANG = { ar: 'العربية', en: 'الإنجليزية', fr: 'الفرنسية', other: 'لغة أخرى' };
const AR = /[\u0600-\u06FF]/;

/* ---------- prepare records ---------- */
const SOURCE_NAME = { alquds: 'مستودع جامعة القدس', najah: 'مكتبة النجاح الرقمية', qspace: 'QSpace (جامعة قطر)',
  uaeu: 'Scholarworks@UAEU', auce: 'AUC Knowledge Fountain', ust: 'مستودع جامعة العلوم والتكنولوجيا', adu: 'مستودع جامعة أبوظبي',
  sba: 'مستودع جامعة سيدي بلعباس', karbala: 'المستودع الرقمي العراقي (جامعة كربلاء)', old: 'فهرس الرسائل العربية' };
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
  r.abstract_en = '';
  r.abstractText = '';
  r.topicLinks = [];
  r.urlCanon = `${BASE}/thesis.html?id=${encodeURIComponent(r.id)}`;
  r.urlHref = sourceUrl || (r.handle ? `https://hdl.handle.net/${r.handle}` : (r.download || ''));
  r.linkDead = r.linkStatus === 'dead' || !/^https?:\/\//.test(r.urlHref);
  const dl = (r.download || '').trim();
  r.fileHref = /^https?:\/\//.test(dl) ? dl : '';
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

/* ---------- topics ---------- */
const topics = [];
for (const t of topicDefs) {
  const members = RECS.filter(r => r.topic === t.slug);
  if (!members.length) continue;
  topics.push({ slug: t.slug, name: t.name, count: members.length, records: members, url: `topic/${t.slug}.html` });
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
const NAV = [['topics.html', 'المواضيع'], ['about.html', 'عن الفهرس'], ['contact.html', 'تواصل']];
function head({ title, desc, canonical, rel, ogType = 'website', jsonld = '', extra = '', ogTitle = '', titleExact = '' }) {
  const t = titleExact || (title ? `${title} · الفهرست` : 'الفهرست · فهرس الرسائل الجامعية العربية');
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="الفهرست">
<meta property="og:title" content="${esc(ogTitle || t)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${BASE}/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="ar_AR">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${rel}assets/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="${rel}assets/favicon-32.png">
<link rel="icon" type="image/png" sizes="16x16" href="${rel}assets/favicon-16.png">
<link rel="apple-touch-icon" href="${rel}assets/apple-touch-icon.png">
<link rel="stylesheet" href="${rel}assets/css/site.css">
${jsonld ? `<script type="application/ld+json">${jsonld}</script>` : ''}
${extra}
</head>
<body>`;
}
function logoSlot(rel) {
  if (!LOGO) return '';
  return `<img class="logo-img" src="${rel}${LOGO}" alt="" width="38" height="34" decoding="async">`;
}
function header(rel, current, withSearch = true) {
  const search = withSearch ? `<form class="head-search" role="search" action="${rel}index.html" method="get">
    <input type="search" name="q" placeholder="ابحث في الرسائل" aria-label="ابحث في الرسائل" autocomplete="off">
  </form>` : '';
  return `<header class="site-head"><div class="wrap head-inner">
  <a class="brand" href="${rel}index.html">${logoSlot(rel)}<span class="brand-mark">الفهرست</span><span class="brand-sub">Al-Fihrist</span></a>
  ${search}
  <nav class="head-nav">${NAV.map(([h, l]) => `<a href="${rel}${h}"${current === h ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
</div></header>`;
}
function footer(rel) {
  return `<footer class="site-foot"><div class="wrap foot-inner">
  <div><span class="wm">الفهرست</span> · فهرس الرسائل الجامعية العربية</div>
  <nav>${NAV.map(([h, l]) => `<a href="${rel}${h}">${l}</a>`).join('')}</nav>
</div>
<div class="wrap" style="margin-top:12px;font-size:12px;line-height:1.9">البيانات من مستودعات جامعية مفتوحة الوصول. النسخة الحالية: ${num(RECS.length)} سجل من ${num(UNIS.length)} جامعة.</div>
</footer>
<script src="${rel}assets/js/page.js" defer></script>
</body>
</html>`;
}
const write = (rel, html) => { const p = path.join(ROOT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, html); };

/* ---------- home ---------- */
const topTopics = topics.slice(0, 12);
const arFirst = (a, b) => ((a.language === 'ar' ? 0 : 1) - (b.language === 'ar' ? 0 : 1));
const latest = (() => {
  const pool = [...RECS].filter(r => r.year).sort((a, b) => arFirst(a, b) || b.year - a.year || a.i - b.i);
  const seenU = new Set(), seenT = new Set(), out = [];
  for (const r of pool) { const u = canonUni(r.university), t = r.topic || 'other'; if (seenU.has(u) || seenT.has(t)) continue; seenU.add(u); seenT.add(t); out.push(r); if (out.length >= 10) break; }
  for (const r of pool) { if (out.length >= 10) break; if (!out.includes(r)) out.push(r); }
  return out;
})();
const homeJson = JSON.stringify({
  '@context': 'https://schema.org', '@type': 'WebSite', name: 'الفهرست', alternateName: 'Al-Fihrist',
  url: BASE + '/', inLanguage: 'ar',
  potentialAction: { '@type': 'SearchAction', target: BASE + '/?q={search_term_string}', 'query-input': 'required name=search_term_string' },
});
const home = head({
  title: SLOGAN, ogTitle: SLOGAN, titleExact: `${SLOGAN} · فهرس الرسائل الجامعية العربية`,
  desc: `${SLOGAN}. فهرس ${num(RECS.length)} رسالة جامعية من ${num(UNIS.length)} جامعة عربية: بحث فوري في العنوان والباحث والجامعة والكلية والمشرف، ورابط مباشر لملف كل رسالة من المصدر.`,
  canonical: BASE + '/', rel: '', jsonld: homeJson,
  extra: '<script type="module" src="assets/js/search.js"></script>',
}) + header('', '', false) + `
<main class="wrap">
  <section class="home-hero">
    <p class="eyebrow">فهرس الرسائل الجامعية العربية</p>
    <h1 class="brand-hero">الفهرست</h1>
    <p class="tagline">${SLOGAN}</p>
    <form class="search-form" id="search-form" role="search" action="index.html" method="get">
      <div class="search-box">
        <svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.6-3.6"></path></svg>
        <input id="q" name="q" type="search" placeholder="ابحث بالعنوان، الباحث، الجامعة، أو المشرف" autocomplete="off" spellcheck="false" aria-label="ابحث في الرسائل">
        <button type="button" class="search-clear" id="clear" aria-label="مسح البحث">×</button>
      </div>
    </form>
    <p class="hero-count"><b>${num(RECS.length)}</b> رسالة: <b>${num(LANG_COUNT.ar)}</b> عربي · <b>${num(LANG_COUNT.en)}</b> إنجليزي${LANG_COUNT.other ? ` · <b>${num(LANG_COUNT.other)}</b> غير محددة` : ''}<span class="hide-sm"> <span class="dot">·</span> من ${num(UNIS.length)} جامعة</span></p>
  </section>

  <section class="results" id="results" aria-live="polite">
    <div class="res-head"><p class="res-count" id="res-count"></p><span class="res-time" id="res-time"></span></div>
    <div class="filters" id="filters"></div>
    <div class="loading-bar" id="loadbar"><i></i></div>
    <ol class="res-list" id="res-list"></ol>
    <button class="res-more" id="res-more" style="display:none" type="button">المزيد</button>
  </section>

  <section class="home-extra">
    <div class="section-head"><h2>تصفح بالموضوع</h2><a href="topics.html">كل المواضيع (${num(topics.length)})</a></div>
    <div class="topic-grid">${topTopics.map(t => `<a class="topic-card" href="${t.url}"><span>${esc(t.name)}</span><span class="n">${num(t.count)}</span></a>`).join('')}</div>
  </section>

  <section class="home-extra" style="padding-top:34px">
    <div class="section-head"><h2>أحدث ما في الفهرس</h2><a href="topics.html">تصفح الكل</a></div>
    <ul class="latest">${latest.map(r => `<li><a href="${r.url}" dir="auto">${esc(trim(r.title, 110))}</a><span class="y">${[r.author, r.collegeAr || canonUni(r.university), r.year].filter(Boolean).map(esc).join(' · ')}</span></li>`).join('')}</ul>
  </section>

  <noscript><div class="note-box"><p><strong>البحث محتاج جافاسكربت مفعّل.</strong> تقدر توصل للرسائل من <a href="topics.html">صفحة المواضيع</a>.</p></div></noscript>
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
  shardData[hashId(r.id)][r.id] = [r.title, r.titleEn || '', r.author || '', r.supervisors.join('، '), r.collegeAr || '', canonUni(r.university), r.year || '', r.degLabel || '', r.langLabel, r.language === 'en' ? 1 : 0, r.subjects.slice(0, 6).join(' · '), tl ? tl.slug : (r.topic || 'other'), tl ? tl.name : 'مواضيع أخرى', r.sourceName, r.urlHref || '', r.fileHref || '', r.handle || ''];
  const u = `../thesis.html?id=${encodeURIComponent(r.id)}`;
  const stubTitle = esc(trim(r.title, 60));
  fs.writeFileSync(path.join(ROOT, 'thesis', `${r.id}.html`), `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${stubTitle}</title><link rel="canonical" href="${r.urlCanon}"><meta http-equiv="refresh" content="0;url=${u}"></head><body><p><a href="${u}">${stubTitle}</a></p></body></html>`);
  thesisCount++;
}
for (let n = 0; n < SHARDS; n++) fs.writeFileSync(path.join(ROOT, 'data', 'rec', `${n}.json`), JSON.stringify(shardData[n]));

const TP_SCRIPT = `(function(){
  var SHARDS = ${SHARDS};
  function hashId(s){ var h=0; for(var i=0;i<s.length;i++){ h=(h*31+s.charCodeAt(i))%100003; } return h%SHARDS; }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function trim(s,n){ s=String(s||'').replace(/\\s+/g,' ').trim(); return s.length<=n?s:s.slice(0,n).replace(/[\\s،,.:;]+$/,'')+'…'; }
  var box=document.getElementById('tp');
  var id=new URLSearchParams(location.search).get('id');
  if(!id){ box.innerHTML='<p class="dead-note">الرابط ناقص. <a href="index.html">ارجع للبحث</a>.</p>'; return; }
  fetch('data/rec/'+hashId(id)+'.json').then(function(r){ return r.json(); }).then(function(sh){
    var d=sh[id];
    if(!d){ box.innerHTML='<p class="dead-note">الرسالة مش موجودة في الفهرس. <a href="index.html">ابحث من جديد</a>.</p>'; return; }
    var title=d[0], titleEn=d[1], author=d[2], sup=d[3], college=d[4], uni=d[5], year=d[6], deg=d[7], lang=d[8], isEn=d[9], subs=d[10], tSlug=d[11], tName=d[12], srcName=d[13], src=d[14], dl=d[15], handle=d[16];
    var canon='https://osamafwz.github.io/alfihrist/thesis.html?id='+encodeURIComponent(id);
    var citation=(author||'')+(year?' ('+year+').':'.')+' '+title+(deg?' [رسالة '+deg+'، '+uni+'].':' [رسالة جامعية، '+uni+'].')+' '+canon;
    var h='';
    h+='<nav class="crumbs"><a href="index.html">الفهرست</a><span class="sep">/</span><a class="crumb-topic" href="topic/'+esc(tSlug)+'.html">'+esc(tName)+'</a><span class="sep">/</span><span class="here">'+esc(trim(title,40))+'</span></nav>';
    var langBadge = isEn ? 'رسالة بالإنجليزية' : (lang === 'الفرنسية' ? 'رسالة بالفرنسية' : (lang && lang !== 'العربية' ? 'رسالة بـ' + lang : 'رسالة بالعربية'));
    h+='<p class="lang-badge">'+langBadge+'</p>';
    h+='<h1 class="thesis-title" dir="auto">'+esc(title)+'</h1>';
    if(titleEn && titleEn!==title) h+='<p class="thesis-title-en">'+esc(titleEn)+'</p>';
    h+='<div class="actions">';
    h+= dl? '<a class="btn btn-primary" href="'+esc(dl)+'" target="_blank" rel="noopener">افتح ملف الرسالة (PDF)</a>' : '<span class="btn btn-off" aria-disabled="true">الملف المباشر مش متاح</span>';
    h+= src? '<a class="btn btn-ghost" href="'+esc(src)+'" target="_blank" rel="noopener">صفحة المصدر</a>' : '';
    h+='<button class="btn" type="button" data-copy="cite-text">نسخ الاقتباس</button></div>';
    h+='<dl class="meta-panel">';
    h+='<div class="meta-row"><dt>الباحث</dt><dd>'+esc(author||'—')+'</dd></div>';
    if(sup) h+='<div class="meta-row"><dt>المشرف</dt><dd>'+esc(sup)+'</dd></div>';
    h+='<div class="meta-row"><dt>الجامعة</dt><dd>'+esc(uni||'—')+'</dd></div>';
    if(college) h+='<div class="meta-row"><dt>الكلية / القسم</dt><dd>'+esc(college)+'</dd></div>';
    h+='<div class="meta-row"><dt>السنة</dt><dd>'+esc(year||'—')+'</dd></div>';
    h+='<div class="meta-row"><dt>الدرجة</dt><dd>'+esc(deg||'غير محددة في المصدر')+'</dd></div>';
    h+='<div class="meta-row"><dt>اللغة</dt><dd>'+esc(lang)+'</dd></div>';
    if(subs) h+='<div class="meta-row"><dt>الموضوعات</dt><dd class="chiprow"><a class="chip" href="topic/'+esc(tSlug)+'.html">'+esc(tName)+'</a><span class="chip">'+esc(subs)+'</span></dd></div>';
    h+='</dl>';
    h+='<section class="section" id="cite-sec"><h2>الاقتباس</h2><div class="cite"><p id="cite-text">'+esc(citation)+'</p><button class="btn copy" type="button" data-copy="cite-text">نسخ الاقتباس</button></div></section>';
    h+='<section class="section" id="simsec" style="display:none"><h2>رسائل قريبة في الموضوع</h2><ul class="similar" id="sim"></ul></section>';
    h+='<p class="source-note">المصدر: <a href="'+esc(src)+'" target="_blank" rel="noopener">'+esc(srcName)+'</a>'+(handle?' · رقم السجل '+esc(handle):'')+'. النص الكامل والملف على مسؤولية المستودع الأصلي. <a href="contact.html">بلّغ عن خطأ في البيانات</a>.</p>';
    box.innerHTML=h;
    document.title=trim(title,70)+' · الفهرست';
    fetch('data/abs/'+hashId(id)+'.json').then(function(r){ return r.json(); }).then(function(ab){
      var txt=ab[id];
      if(!txt) return;
      var sec=document.createElement('section');
      sec.className='section';
      sec.innerHTML='<h2>الملخص</h2><p class="abstract" dir="auto">'+esc(txt)+'</p>';
      var cite=document.getElementById('cite-sec');
      if(cite && cite.parentNode===box) box.insertBefore(sec,cite); else box.appendChild(sec);
    }).catch(function(){});
    fetch('data/sim/'+hashId(id)+'.json').then(function(r){ return r.json(); }).then(function(sm){
      var list=(sm&&sm[id])||[];
      if(!list.length) return;
      document.getElementById('simsec').style.display='';
      document.getElementById('sim').innerHTML=list.map(function(o){
        return '<li><a href="thesis.html?id='+encodeURIComponent(o[0])+'">'+esc(trim(o[1],90))+'</a><span class="m">'+esc(o[2])+' · '+esc(o[3])+' · '+esc(o[4])+'</span></li>';
      }).join('');
    }).catch(function(){});
  }).catch(function(){ box.innerHTML='<p class="dead-note">مش قادرين نحمّل بيانات الرسالة. جرّب تحديث الصفحة.</p>'; });
})();`;

const thesisShell = head({
  title: 'صفحة الرسالة',
  desc: 'صفحة رسالة جامعية في الفهرست: العنوان والباحث والمشرف والجامعة وزر تحميل ملف PDF المباشر من المستودع.',
  canonical: BASE + '/thesis.html', rel: '', ogType: 'article',
}) + header('', '') + `
<main class="wrap page narrow" id="tp"><p class="page-sub">جارٍ تحميل بيانات الرسالة…</p></main>
` + footer('');
write('thesis.html', thesisShell.replace('</body>', `<script>${TP_SCRIPT}</script>\n</body>`));

/* ---------- topic pages (paginated) ---------- */
fs.rmSync(path.join(ROOT, 'topic'), { recursive: true, force: true });
fs.mkdirSync(path.join(ROOT, 'topic'), { recursive: true });
let topicPages = 0;
const topicPageUrls = [];
const rowOf = r => `<li><h3><a href="../${r.url}" dir="auto">${esc(trim(r.title, 120))}</a></h3><p class="m">${[r.author, r.collegeAr || canonUni(r.university), r.year, r.degLabel, r.langLabel].filter(Boolean).map(esc).join(' · ')}</p></li>`;
for (const t of topics) {
  const rows = [...t.records].sort((a, b) => arFirst(a, b) || (b.year || 0) - (a.year || 0) || a.title.localeCompare(b.title));
  const pages = Math.ceil(rows.length / PER_PAGE);
  for (let p = 0; p < pages; p++) {
    const chunk = rows.slice(p * PER_PAGE, (p + 1) * PER_PAGE);
    const file = p === 0 ? `topic/${t.slug}.html` : `topic/${t.slug}-${p + 1}.html`;
    const canon = `${BASE}/${file}`;
    const title = p === 0 ? t.name : `${t.name} · صفحة ${num(p + 1)}`;
    const prev = p === 0 ? null : (p === 1 ? `${t.slug}.html` : `${t.slug}-${p}.html`);
    const next = p === pages - 1 ? null : `${t.slug}-${p + 2}.html`;
    const html = head({
      title, desc: `${num(rows.length)} رسالة جامعية في موضوع ${t.name}${p ? ` (صفحة ${num(p + 1)})` : ''}، من ${num(UNIS.length)} جامعة عربية، مع رابط مباشر للنص الكامل.`,
      canonical: canon, rel: '../',
      jsonld: JSON.stringify({ '@context': 'https://schema.org', '@type': 'CollectionPage', name: t.name, inLanguage: 'ar', url: canon, isPartOf: { '@type': 'WebSite', name: 'الفهرست', url: BASE + '/' } }),
      extra: (prev ? `<link rel="prev" href="${BASE}/topic/${prev}">` : '') + (next ? `<link rel="next" href="${BASE}/topic/${next}">` : ''),
    }) + header('../', 'topics.html') + `
<main class="wrap page">
  <nav class="crumbs"><a href="../index.html">الفهرست</a><span class="sep">/</span><a href="../topics.html">المواضيع</a><span class="sep">/</span><span>${esc(t.name)}</span></nav>
  <h1 class="page-title">${esc(t.name)}</h1>
  <p class="page-sub">${num(rows.length)} رسالة في هذا الموضوع (${num(t.records.filter(r => !r.language || r.language === 'ar').length)} عربي و${num(t.records.filter(r => r.language && r.language !== 'ar').length)} لغات أخرى). الترتيب: العربي أولًا ثم اللغات الأخرى، من الأحدث${pages > 1 ? ` · صفحة ${num(p + 1)} من ${num(pages)}` : ''}.</p>
  <ol class="list">${chunk.map(rowOf).join('')}</ol>
  <nav class="pager">${prev ? `<a href="${prev}">الصفحة السابقة</a>` : '<span></span>'}${next ? `<a href="${next}">الصفحة التالية</a>` : '<span></span>'}</nav>
  <p style="margin-top:26px"><a href="../topics.html">كل المواضيع</a></p>
</main>
` + footer('../');
    write(file, html);
    topicPages++;
    topicPageUrls.push([file, '0.6']);
  }
}

/* ---------- topics index ---------- */
const topicsHtml = head({
  title: 'المواضيع', desc: `تصفح ${num(RECS.length)} رسالة جامعية بالموضوع: ${topics.slice(0, 6).map(t => t.name).join('، ')}.`,
  canonical: `${BASE}/topics.html`, rel: '',
}) + header('', 'topics.html') + `
<main class="wrap page">
  <nav class="crumbs"><a href="index.html">الفهرست</a><span class="sep">/</span><span>المواضيع</span></nav>
  <h1 class="page-title">تصفح بالموضوع</h1>
  <p class="page-sub">${num(RECS.length)} رسالة موزعة على ${num(topics.length)} موضوع، مأخوذة من الكليات والأقسام والتصنيفات الموجودة في المستودعات نفسها.</p>
  <div class="topic-grid big">${topics.map(t => `<a class="topic-card" href="${t.url}"><span>${esc(t.name)}</span><span class="n">${num(t.count)}</span></a>`).join('')}</div>
  <h2 style="margin:40px 0 12px;font-size:19px">بالجامعة</h2>
  <div class="uni-grid">${UNIS.slice(0, 60).map(([u, n]) => `<a class="uni-row" href="index.html?q=${encodeURIComponent(u)}"><span>${esc(u)}</span><span class="n">${num(n)}</span></a>`).join('')}</div>
</main>
` + footer('');
write('topics.html', topicsHtml);

/* ---------- about ---------- */
const aboutHtml = head({
  title: 'عن الفهرست', desc: `عن الفهرست: فهرس مفتوح لـ${num(RECS.length)} رسالة جامعية من ${num(UNIS.length)} جامعة، بروابط مباشرة لملفات الرسائل من المصدر، بدون تسجيل أو دفع.`,
  canonical: `${BASE}/about.html`, rel: '',
}) + header('', 'about.html') + `
<main class="wrap page narrow">
  <nav class="crumbs"><a href="index.html">الفهرست</a><span class="sep">/</span><span>عن الفهرس</span></nav>
  <h1 class="page-title">عن الفهرست</h1>
  <p class="page-sub">${SLOGAN}</p>
  <section class="section"><h2>إيه اللي في الفهرس</h2>
  <p>${num(RECS.length)} سجل رسالة جامعية (ماجستير ودكتوراه) من ${num(UNIS.length)} جامعة عربية، ${num(LANG_COUNT.ar)} بالعربية و${num(LANG_COUNT.en)} بالإنجليزية. كل سجل فيه العنوان والباحث والمشرف والجامعة والكلية والسنة والدرجة واللغة، ورابط مباشر لملف الرسالة في مستودع جامعتها.</p></section>
  <section class="section"><h2>من فين جات البيانات</h2>
  <p>كل السجلات مسحوبة من مستودعات جامعية مفتوحة الوصول عبر بروتوكول OAI-PMH أو واجهة DSpace العامة، ومن فهرس الرسائل العربية القديم اللي كان بيجمع مستودعات تانية. مفيش ملفات رسائل مستضافة هنا: زرار «فتح المصدر والتحميل» بيوديك لصفحة الرسالة عند الجامعة، والملف هناك على مسؤولية المستودع الأصلي.</p></section>
  <section class="section"><h2>المواضيع</h2>
  <p>التقسيم بالتخصصات (${num(topics.length)} موضوع) مبني على الكليات والأقسام والتصنيفات الموجودة فعلاً في المستودعات، مش على كلمات مفتاحية مخترعة. صفحة كل رسالة بتعرض الكلية/القسم زي ما هو مكتوب في المصدر.</p></section>
  <section class="section"><h2>البحث</h2>
  <p>البحث بيشتغل في المتصفح نفسه على فهرس مبني مسبقًا، بيفهم التشكيل والهمزات والتاء المربوطة والألف المقصورة، وبيدور في العنوان والملخص والباحث والمشرف والجامعة والكلية والسنة، عربي وإنجليزي، من غير تسجيل ولا إعلانات.</p></section>
</main>
` + footer('');
write('about.html', aboutHtml);

/* ---------- contact ---------- */
const contactHtml = head({
  title: 'تواصل', desc: 'تواصل مع الفهرست: بلاغ عن خطأ في البيانات، أو اقتراح مستودع جديد، أو أي ملاحظة.',
  canonical: `${BASE}/contact.html`, rel: '',
}) + header('', 'contact.html') + `
<main class="wrap page narrow">
  <nav class="crumbs"><a href="index.html">الفهرست</a><span class="sep">/</span><span>تواصل</span></nav>
  <h1 class="page-title">تواصل</h1>
  <p class="page-sub">الفهرست مشروع فردي مستقل، ومفتوح لأي ملاحظة.</p>
  <div class="contact-box">
    <p><strong>الإيميل</strong></p>
    <a class="btn btn-primary" href="mailto:osamafwz@gmail.com?subject=%D8%A7%D9%84%D9%81%D9%87%D8%B1%D8%B3%D8%AA">osamafwz@gmail.com</a>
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
<p class="page-sub">الرابط ده مش موجود. جرّب البحث من <a href="index.html">الصفحة الرئيسية</a> أو تصفح <a href="topics.html">المواضيع</a>.</p></main>
` + footer('');
write('404.html', notFound);

/* ---------- search index ---------- */
const idxDir = path.join(ROOT, 'search/idx');
const docsDir = path.join(ROOT, 'search/docs');
fs.rmSync(path.join(ROOT, 'search'), { recursive: true, force: true });
fs.mkdirSync(idxDir, { recursive: true });
fs.mkdirSync(docsDir, { recursive: true });
const MASK = { title: 1, author: 2, supervisor: 4, subjects: 8, college: 16, abstract: 32, year: 64 };
const HOT_LIMIT = 220 * 1024;
// pass 1: bucket by 2 chars to find hot prefixes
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
const docBits = RECS.map(r => {
  let m = (r.language === 'en' ? 128 : 0) | (r.degree === 'ma' ? 256 : r.degree === 'phd' ? 512 : 0);
  m |= ((topicIdx.get(r.topic) ?? 14) + 1) << 10;
  m |= (((r.year || 1970) - 1970) & 127) << 14;
  return m;
});
for (const r of RECS) {
  addField(r.title + ' ' + (r.titleEn || ''), 'title', r.i);
  addField(r.author, 'author', r.i);
  addField(r.supervisors.join(' '), 'supervisor', r.i);
  addField(r.subjects.join(' '), 'subjects', r.i);
  addField([r.college, r.university].join(' '), 'college', r.i);
  // abstract intentionally not indexed (removed from the site by user decision)
  addField(r.year, 'year', r.i);
  docShards[r.i % DOC_SHARDS][r.i] = [r.title, r.author, r.collegeAr || '', r.year, r.degLabel, r.language, canonUni(r.university), r.url, r.subjects.slice(0, 6).join(' · ')];
}
// تفتيت تدريجي: أي مفتاح يتعدى الحد الأقصى بياخد حرف زيادة
const LIMIT = 220 * 1024;
const keyOf = new Map();          // token -> key
const sizeOf = (b) => Buffer.byteLength(JSON.stringify(b));
for (const [k, b] of pre) for (const tok in b) keyOf.set(tok, k);
const split = [];                 // [prefix, depth]
for (let depth = 2; depth < 6; depth++) {
  const groups = new Map();
  for (const [tok, k] of keyOf) {
    if (k.length !== depth) continue;
    if (!groups.has(k)) groups.set(k, {});
    groups.get(k)[tok] = pre.get(tok.slice(0, 2))[tok];
  }
  let changed = false;
  for (const [k, b] of groups) {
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
// ادمج بتات كل سجل (اللغة/الدرجة/الموضوع/السنة) في كل ظهور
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
  unis: UNIS.slice(0, 200).map(([name, count]) => [canonUni(name), count]),
  years: YEARS,
  stats: { tokens: [...buckets.values()].reduce((a, b) => a + Object.keys(b).length, 0), indexBytes: idxBytes, docBytes, maxShard, maxKey },
};
fs.writeFileSync(path.join(ROOT, 'search/manifest.json'), JSON.stringify(manifest));

/* ---------- sitemap + robots ---------- */
const urls = [['', '1.0'], ['topics.html', '0.9'], ['about.html', '0.5'], ['contact.html', '0.5']]
  .concat(topicPageUrls)
  .concat(RECS.map(r => [r.url, '0.7']));
let sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
sitemap += urls.map(([l, p]) => `  <url><loc>${BASE}/${l}</loc><lastmod>${BUILD_DATE}</lastmod><priority>${p}</priority></url>`).join('\n');
sitemap += `\n</urlset>\n`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap);
fs.writeFileSync(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml\n`);

console.log(JSON.stringify({
  records: RECS.length, theses: thesisCount, topics: topics.length, topicPages,
  idxFiles: buckets.size, splits: split.length, idxMB: +(idxBytes / 1048576).toFixed(1), maxShardKB: +(maxShard / 1024).toFixed(0), maxKey,
  docMB: +(docBytes / 1048576).toFixed(1), sitemapUrls: urls.length,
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
