// الصفحة الرئيسية — نسخة إنتاج من قالب المولى (ديسكتوب + موبايل في تصميم واحد).
// كل الأرقام والسجلات تُقرأ من بيانات الموقع وقت البناء. لا يوجد رقم مكتوب باليد.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n || 0).toLocaleString('en-US');
const trim = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n).replace(/[\s،,.:;·-]+$/, '') + '…'; };
const readJSON = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fb; } };
const goodYear = y => { const s = String(y || '').trim(); return /^(1[89]\d\d|20\d\d)$/.test(s) ? s : ''; };

export function renderHome(ctx) {
  const { ROOT, BASE, SLOGAN, BUILD_DATE, OG_IMAGE, jsonld } = ctx;
  const thesesCount = ctx.thesesCount;
  const latestTheses = ctx.latestTheses || [];

  const booksMf = readJSON(path.join(ROOT, 'data/books/manifest.json'), {});
  const artMf = readJSON(path.join(ROOT, 'data/art/manifest.json'), {});
  const patMf = readJSON(path.join(ROOT, 'data/patents/manifest.json'), {});
  const journals = readJSON(path.join(ROOT, 'data/art/journals.json'), []);
  const stats = readJSON(path.join(ROOT, 'data/stats.json'), {});
  const isced = readJSON(path.join(ROOT, 'data/isced.json'), null);
  const ledger = readJSON(path.join(ROOT, 'data/added-ledger.json'), {});
  const nav = readJSON(path.join(ROOT, 'build/partials/nav.json'), []);

  const booksCount = Number(booksMf.count || 0);
  const artCount = Number(artMf.count || 0);
  const patCount = Number(patMf.count || 0);
  const magCount = Array.isArray(journals) ? journals.length : 0;
  const total = thesesCount + artCount + booksCount + patCount + magCount;
  const unisCount = Number(stats.universities || 0);
  const addedToday = Object.values(ledger).filter(d => d === BUILD_DATE).length;

  const ASSET_V = ctx.ASSET_V || (() => {
    const h = crypto.createHash('sha1');
    for (const f of ['assets/css/site.css', 'assets/js/search.js', 'assets/js/page.js', 'assets/js/counts.js', 'assets/js/text.js', 'assets/js/families.js', 'assets/js/iscedlist.js', 'assets/js/srcbox.js', 'assets/js/jsonld.js']) {
      try { h.update(fs.readFileSync(path.join(ROOT, f))); } catch {}
    }
    return h.digest('hex').slice(0, 10);
  })();
  const OG = ctx.OG_IMAGE || (() => {
    try {
      const files = fs.readdirSync(path.join(ROOT, 'assets')).filter(f => /^og-cover-[0-9a-f]+\.png$/.test(f)).sort();
      return files.length ? 'assets/' + files[files.length - 1] : 'assets/og.png';
    } catch { return 'assets/og.png'; }
  })();

  const CSS_V = (() => {
    try { return crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, 'assets/css/home.css'))).digest('hex').slice(0, 10); }
    catch { return '1'; }
  })();

  /* ---------- العائلات ---------- */
  const FAM = [
    { id: 'theses', name: 'الرسائل الجامعية', count: thesesCount, href: 'theses.html', color: 'var(--fam-theses)', bg: 'var(--fam-theses-bg)', note: unisCount ? `من ${num(unisCount)} جامعة عربية` : 'مستودعات جامعية' },
    { id: 'articles', name: 'المقالات العلمية', count: artCount, href: 'articles.html', color: 'var(--fam-articles)', bg: 'var(--fam-articles-bg)', note: `${num(Number(artMf.journalCount || 0))} دورية` },
    { id: 'books', name: 'الكتب والمخطوطات', count: booksCount, href: 'books.html', color: 'var(--fam-books)', bg: 'var(--fam-books-bg)', note: `${num(Number(booksMf.withPdf || 0))} بملف مباشر` },
    { id: 'magazines', name: 'المجلات العلمية', count: magCount, href: 'magazines.html', color: 'var(--fam-journals)', bg: 'var(--fam-journals-bg)', note: 'أعداد ودوريات كاملة' },
    { id: 'patents', name: 'براءات الاختراع', count: patCount, href: 'patents.html', color: 'var(--fam-patents)', bg: 'var(--fam-patents-bg)', note: `${num(Number(patMf.withAbstract || 0))} بملخص` },
  ];
  const pct = n => Math.max(0.4, (n / (total || 1)) * 100).toFixed(1);

  /* ---------- التخصصات (ISCED-F 2013) ---------- */
  const iscedBroad = (isced && isced.taxonomy && isced.taxonomy.broad) || {};
  const iscedCount = b => {
    if (!isced || !isced.counts) return 0;
    let n = 0;
    for (const k of ['theses', 'books', 'articles']) {
      const by = (isced.counts[k] && isced.counts[k].by_code) || {};
      for (const [c, v] of Object.entries(by)) if (c && c.startsWith(b)) n += v;
    }
    return n;
  };
  const broadCodes = Object.keys(iscedBroad);

  /* ---------- أحدث الإضافات (من كل عائلة) ---------- */
  const led = id => ledger[id] || '';
  const items = [];
  const addThesis = r => items.push({
    fam: 'theses', famName: 'رسالة جامعية', color: 'var(--fam-theses)', bg: 'var(--fam-theses-bg)',
    sub: r.topicLinks && r.topicLinks[0] ? r.topicLinks[0].name : (r.collegeAr || ''),
    title: r.title, url: r.url, author: r.author || '', source: r.university || '', year: goodYear(r.year),
    abstract: r.abstract || '', date: led(r.id), tag: r.degLabel || '',
  });
  const addBook = b => items.push({
    fam: 'books', famName: 'كتاب', color: 'var(--fam-books)', bg: 'var(--fam-books-bg)',
    sub: b[7] || '', title: b[1], url: 'book.html?id=' + encodeURIComponent(b[0]),
    author: b[2] || '', source: b[7] || '', year: goodYear(b[3]), abstract: '', date: led(b[0]), tag: b[5] ? num(b[5]) + ' صفحة' : '',
  });
  const addArticle = a => items.push({
    fam: 'articles', famName: 'مقالة محكمة', color: 'var(--fam-articles)', bg: 'var(--fam-articles-bg)',
    sub: a[3] || '', title: a[1], url: 'article.html?doi=' + encodeURIComponent(a[0]),
    author: a[2] || '', source: a[3] || '', year: goodYear(a[4]), abstract: '', date: led(a[0]), tag: '',
  });
  const addPatent = p => items.push({
    fam: 'patents', famName: 'براءة اختراع', color: 'var(--fam-patents)', bg: 'var(--fam-patents-bg)',
    sub: p[3] || '', title: p[1], url: 'patent.html?id=' + encodeURIComponent(p[0]),
    author: p[2] || '', source: p[3] || '', year: goodYear(p[4]), abstract: p[8] || '', date: led(p[0]), tag: '',
  });
  const addJournal = j => items.push({
    fam: 'magazines', famName: 'مجلة علمية', color: 'var(--fam-journals)', bg: 'var(--fam-journals-bg)',
    sub: 'دورية كاملة', title: j[0], url: 'articles.html?journal=' + encodeURIComponent(j[0]),
    author: '', source: '', year: '', abstract: '', date: led('journal:' + j[0]), tag: num(j[1]) + ' مقالة',
  });

  latestTheses.slice(0, 4).forEach(addThesis);
  (booksMf.latest || []).slice(0, 2).forEach(addBook);
  (artMf.latest || []).slice(0, 2).forEach(addArticle);
  (patMf.latest || []).slice(0, 1).forEach(addPatent);
  if (journals.length) addJournal(journals[0]);
  if (latestTheses.length > 4) addThesis(latestTheses[4]);

  const feedCard = it => `
        <article class="record-card">
          <div class="record-top-row">
            <div class="record-badges">
              <span class="badge-family" style="background:${it.bg}; color:${it.color};">${esc(it.famName)}</span>
              ${it.sub ? `<span class="badge-disc">${esc(trim(it.sub, 46))}</span>` : ''}
              ${it.date === BUILD_DATE ? '<span class="badge-new">جديد اليوم</span>' : ''}
            </div>
            <span class="record-date">${it.date ? esc(it.date) : (it.year ? esc(it.year) : '')}</span>
          </div>
          <h3 class="record-title"><a href="${esc(it.url)}" dir="auto" style="color:inherit; text-decoration:none;">${esc(trim(it.title, 190))}</a></h3>
          ${it.abstract ? `<div class="abstract-box"><div class="abstract-label"><span>ملخص السجل:</span></div><p class="record-abstract">${esc(trim(it.abstract, 230))}</p></div>` : ''}
          <div class="record-footer">
            <div class="record-meta-info">
              ${it.author ? `<span><strong>المؤلف/الجهة:</strong> ${esc(trim(it.author, 60))}</span><span>·</span>` : ''}
              ${it.source ? `<span><strong>المصدر:</strong> ${esc(trim(it.source, 60))}</span>` : ''}
              ${it.year ? `<span class="num">${esc(it.year)}</span>` : ''}
              ${it.tag ? `<span class="badge-disc">${esc(it.tag)}</span>` : ''}
            </div>
            <a class="pdf-btn" href="${esc(it.url)}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12h14"/><polyline points="13 6 19 12 13 18"/></svg>
              <span>افتح السجل</span>
            </a>
          </div>
        </article>`;

  const navLinks = (Array.isArray(nav) ? nav : []).map(([h, l]) =>
    `<a href="${esc(h)}"${h === 'index.html' ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('');

  const chips = [
    ['الذكاء الاصطناعي', 'الذكاء الاصطناعي'],
    ['التناضح العكسي', 'التناضح العكسي'],
    ['الاقتصاد', 'الاقتصاد'],
    ['مخطوطات', 'مخطوطات'],
    ['علم النفس', 'علم النفس'],
  ];

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8"><meta name="theme-color" content="#f7f9fc">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(SLOGAN)} · فهرس الرسائل الجامعية العربية</title>
<meta name="description" content="${esc(`${SLOGAN}. فهرس ${num(total)} سجلًا عربيًا في 5 عائلات: ${num(thesesCount)} رسالة جامعية و${num(artCount)} مقالة علمية و${num(booksCount)} كتابًا و${num(patCount)} براءة اختراع و${num(magCount)} مجلة، مع رابط مباشر لملف كل سجل من مصدره.`)}">
<link rel="canonical" href="${esc(BASE + '/')}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="الفهرست">
<meta property="og:title" content="${esc(SLOGAN)}">
<meta property="og:description" content="${esc(`${SLOGAN}. ${num(total)} سجلًا عربيًا في 5 عائلات.`)}">
<meta property="og:url" content="${esc(BASE + '/')}">
<meta property="og:image" content="${esc(BASE + '/' + OG)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:locale" content="ar_AR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(SLOGAN)}">
<meta name="twitter:description" content="${esc(`${SLOGAN}. ${num(total)} سجلًا عربيًا في 5 عائلات.`)}">
<link rel="icon" href="assets/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="assets/favicon-32.png">
<link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/css/home.css?v=${CSS_V}">
${jsonld ? `<script type="application/ld+json">${jsonld}</script>` : ''}
<script type="module" src="assets/js/search.js?v=${ASSET_V}"></script>
<script type="module" src="assets/js/families.js?v=${ASSET_V}"></script>
</head>
<body>
<div class="page-shell">

  <header class="app-nav site-nav">
    <a class="brand" href="index.html">
      <svg class="brand-logo-svg" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="الفهرست">
        <rect width="44" height="44" rx="11" fill="#0F766E"/>
        <rect x="8" y="10" width="5" height="24" rx="2.5" fill="#5EEAD4"/>
        <rect x="15.5" y="10" width="5" height="17" rx="2.5" fill="#99F6E4" fill-opacity="0.75"/>
        <path d="M31 15.5C31 13.0147 28.9853 11 26.5 11C24.0147 11 22 13.0147 22 15.5C22 17.9853 24.0147 20 26.5 20H31V24.5C31 27.5376 28.5376 30 25.5 30H15.5" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="26.5" cy="7.2" r="2.1" fill="#FDE047"/>
      </svg>
      <div class="brand-text">
        <span class="brand-name">الفهرست <span class="brand-tag">مفتوح</span></span>
        <span class="brand-sub">دليل الوصول الفوري للمعرفة العربية</span>
      </div>
    </a>
    <nav class="nav-links">${navLinks}</nav>
    <div class="live-counter-pill" title="إجمالي السجلات المفهرسة">
      <span class="pulse-dot"></span>
      <span class="num">${num(total)}</span><span>سجل</span>
      <span style="color:var(--border-strong)">|</span>
      <span class="num">${num(broadCodes.length)}</span><span>تخصص</span>
    </div>
  </header>

  <section class="surface">
    <div class="hero-section">
      <div class="hero-headline-row">
        <h1 class="hero-title">ابحث في <span>${num(total)}</span> سجلًا عربيًا، وحمّل الملف من مصدره بضغطة واحدة.</h1>
        <div class="hero-promises">
          <span><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> مطابقة داخل الملخصات</span>
          <span><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> بدون تسجيل دخول</span>
        </div>
      </div>

      <form class="searchbox command-box" id="search-form" role="search" action="index.html" method="get">
        <div class="search-icon-box">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        </div>
        <input id="q" name="q" type="search" class="command-input" placeholder="اكتب كلمة بالعربية للبحث في العنوان أو المؤلف أو الجامعة أو داخل الملخص..." autocomplete="off" spellcheck="false" aria-label="ابحث">
        <button type="button" class="clear-btn" id="clear" aria-label="مسح البحث">✕</button>
        <span class="kbd-shortcut">/</span>
        <button type="submit" class="search-action-btn">بحث فوري</button>
      </form>

      <div class="quick-queries">
        <span>جرّب البحث:</span>
        ${chips.map(([label, q]) => `<a class="quick-chip" href="index.html?q=${encodeURIComponent(q)}">${esc(label)}</a>`).join('')}
      </div>
    </div>
  </section>

  <section id="results" hidden aria-live="polite">
    <div class="results-head">
      <div><h2 id="res-title">أحدث ما في الفهرست</h2><p id="res-sub">سجلات حقيقية من المستودعات الجامعية، الأحدث أولًا.</p></div>
      <a class="cta-link" href="isced.html">تصفح كل التخصصات ←</a>
    </div>
    <div class="fam-row" id="families" hidden></div>
    <div class="filters" id="filters" hidden></div>
    <div class="loading-bar" id="loadbar"><i></i></div>
    <div class="result-top"><span id="res-count"></span><span class="res-time" id="res-time"></span></div>
    <ol class="cards" id="res-list"></ol>
    <div class="more-wrap"><button class="res-more" id="res-more" style="display:none" type="button">المزيد</button></div>
  </section>


  <section class="surface browse-surface">
    <div class="families-section">
      <div class="section-header">
        <div class="section-title">
          <span>عائلات المحتوى الخمس</span>
          <span style="font-weight:400; color:var(--text-muted); font-size:12px;">(أرقام حقيقية من الفهرس)</span>
        </div>
        <span style="font-size:11.5px; color:var(--text-muted);">اضغط للانتقال للعائلة</span>
      </div>
      <div class="families-grid">
        ${FAM.map(f => `<a class="family-card" href="${esc(f.href)}" style="--card-accent:${f.color}">
          <div class="family-card-top"><span class="family-dot" style="background:${f.color}"></span><span class="family-count">${num(f.count)}</span></div>
          <div class="family-name">${esc(f.name)}</div>
          <div style="font-size:10.5px; color:var(--text-muted); margin-top:3px;">${esc(f.note)}</div>
        </a>`).join('')}
      </div>
    </div>
  </section>

  <section class="surface">
    <div class="disciplines-section">
      <div class="section-header" style="margin-bottom:8px;">
        <div class="section-title"><span>التصنيف الأكاديمي المعتمد (${num(broadCodes.length)} تخصصًا)</span></div>
        <a class="cta-link" href="isced.html">كل التخصصات ←</a>
      </div>
      <div class="disciplines-track">
        ${broadCodes.map(b => `<a class="disc-pill" href="isced/${esc(b)}.html">${esc(iscedBroad[b])}<span class="num">${num(iscedCount(b))}</span></a>`).join('')}
      </div>
    </div>
  </section>

  <section class="surface feed-surface">
    <div class="workspace-grid">
      <main>
        <div class="feed-header">
          <div class="feed-title-group">
            <h2 style="font-size:16px; font-weight:700;">أحدث ما في الفهرس</h2>
            ${addedToday ? `<span class="daily-badge"><span class="pulse-dot"></span> أضيف اليوم <span class="num">${num(addedToday)}</span> سجل</span>` : ''}
          </div>
          <div class="results-meta">آخر تحديث ${esc(BUILD_DATE)}</div>
        </div>
        <div class="records-list">
          ${items.map(feedCard).join('\n')}
        </div>
      </main>
      <aside class="side-panel">
        <div class="panel-card">
          <h3><span>دليل «الفهرست» المفتوح</span><span style="color:var(--brand-primary); font-size:11px;">مجاني للجميع</span></h3>
          <ul class="manifesto-list">
            <li><span class="check-icon">✓</span><span><strong>بدون حساب أو بريد:</strong> ادخل وابحث فورًا دون نماذج تسجيل أو جدران دفع.</span></li>
            <li><span class="check-icon">✓</span><span><strong>التحميل من المصدر:</strong> رابط مباشر للمستودع الأصلي، مش نسخة على سيرفرنا.</span></li>
            <li><span class="check-icon">✓</span><span><strong>فهرسة الملخصات:</strong> البحث يلتقط الكلمات داخل الملخص ويُبرز سياقها.</span></li>
            <li><span class="check-icon">✓</span><span><strong>خمس عائلات في مكان واحد:</strong> رسائل، مقالات، كتب ومخطوطات، مجلات، وبراءات اختراع.</span></li>
          </ul>
        </div>
        <div class="panel-card">
          <h3><span>توزيع الـ <span class="num">${num(total)}</span> سجل</span><span style="color:var(--text-muted); font-size:11px;">100%</span></h3>
          <div>
            ${FAM.map(f => `<div class="stat-row">
              <div class="stat-row-top"><span>${esc(f.name)}</span><span class="num">${num(f.count)}</span></div>
              <div class="progress-bar"><div class="progress-fill" style="width:${pct(f.count)}%; background:${f.color}"></div></div>
            </div>`).join('')}
          </div>
        </div>
      </aside>
    </div>
  </section>

  <noscript><div class="surface" style="padding:16px;"><p><strong>البحث محتاج جافاسكربت مفعّل.</strong> تقدر توصل للسجلات من <a href="isced.html">صفحة التخصصات</a> أو <a href="universities.html">صفحة الجامعات</a>.</p></div></noscript>

  <footer class="site-footer">
    <div><strong style="color:var(--text-primary)">الفهرست</strong> — ${esc(SLOGAN)} · ${num(total)} سجل في 5 عائلات.</div>
    <nav>${(Array.isArray(nav) ? nav : []).filter(([h]) => h !== 'isced.html').map(([h, l]) => `<a href="${esc(h)}">${esc(l)}</a>`).join('')}</nav>
    <button class="share-btn" type="button" data-share aria-label="مشاركة الصفحة">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.4 10.8 15.6 6.4M8.4 13.2l7.2 4.4"/></svg>
      <span>مشاركة</span>
    </button>
  </footer>

</div>
<script src="assets/js/page.js?v=${ASSET_V}" defer></script>
</body>
</html>`;
  return html;
}
