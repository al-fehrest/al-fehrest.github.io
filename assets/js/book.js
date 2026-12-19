// صفحة تفاصيل كتاب واحد: book.html?id=...
import { esc, nf, cleanTitle, cleanPublisher, cleanDate, fileLabel } from './bookdata.js?v=2849425d5e';
import { setJsonLd, peopleList, langCode } from './jsonld.js';
import { srcChip } from './srcbox.js';
import { imgPdfSource, planPdf, partsOf, downloadPdf } from './imgpdf.js?v=1';

const $ = id => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id') || '';

function row(label, value) {
  if (!value) return '';
  return '<div class="bk-row"><dt>' + label + '</dt><dd><bdi>' + esc(value) + '</bdi></dd></div>';
}

async function main() {
  const r0 = document.getElementById('rows');
  if (r0 && !r0.children.length) r0.innerHTML = '<div class="bk-row"><dt>الحالة</dt><dd>جارٍ تحميل بيانات الكتاب…</dd></div>';
  if (!id) { $('title').textContent = 'لم يُحدَّد كتاب'; return; }
  const book = await window.__bookById(id);
  if (!book) {
    $('title').textContent = 'الكتاب غير موجود';
    $('who').textContent = '';
    $('rows').innerHTML = '<div class="bk-row"><dt>ملاحظة</dt><dd>لا يوجد سجل بهذا المعرّف. عُد إلى صفحة الكتب وافتح الكتاب من نتائج البحث.</dd></div>';
    return;
  }
  document.title = book.title + ' · الفهرست';
  $('crumb').textContent = book.title.slice(0, 40);
  $('title').innerHTML = '<bdi>' + esc(cleanTitle(book.title)) + '</bdi>';
  $('who').innerHTML = book.author ? '<bdi>' + esc(book.author) + '</bdi>' : '';
  if (window.FHREC) window.FHREC.badges(document.getElementById('badges'), [
    { t: 'topic', v: book.subject },
    { t: 'year', v: (String(cleanDate(book.date)).match(/(1[0-9]{3}|20[0-9]{2})/) || [])[1] },
    { t: 'lang', v: book.language }
  ]);
  var rid = document.getElementById('rid'); if (rid) rid.textContent = String(book.id || '');
  var srcEl = document.getElementById('src'); if (srcEl && book.provider) srcEl.innerHTML = 'مصدر الملف: <b>' + esc(book.provider) + '</b>';
  $('rows').innerHTML = [
    row('المؤلف', book.author),
    row('الناشر', cleanPublisher(book.publisher)),
    row('مكان النشر', cleanPublisher(book.place)),
    row('تاريخ النشر', cleanDate(book.date)),
    row('اللغة', book.language),
    row('الموضوع', book.subject),
    row('عدد الصفحات', book.pages)
  ].join('');

  const btns = [];
  const canon = 'https://osamafwz.github.io/alfihrist/book.html?id=' + encodeURIComponent(book.id);
  const ld = { '@context': 'https://schema.org', '@type': 'Book', name: cleanTitle(book.title), url: canon, identifier: String(book.id || '') };
  const au = peopleList(book.author); if (au) ld.author = au;
  const pub = cleanPublisher(book.publisher); if (pub) ld.publisher = { '@type': 'Organization', name: pub };
  const dpRaw = cleanDate(book.date);
  const dpYear = (String(dpRaw).match(/(1[0-9]{3}|20[0-9]{2})/) || [])[1];
  if (dpYear) ld.datePublished = dpYear;
  const lg = langCode(book.language); if (lg) ld.inLanguage = lg;
  const pg = parseInt(String(book.pages || '').replace(/[^\d]/g, ''), 10); if (Number.isFinite(pg) && pg > 0) ld.numberOfPages = pg;
  if (book.subject) ld.about = String(book.subject);
  if (book.handle) ld.sameAs = String(book.handle);
  setJsonLd(ld);
  // مصادر النص: أي مصدر جديد يتضاف بسطر واحد هنا (البادئة → اسم المصدر اللي بيتسلم للـWorker).
  const TEXT_SOURCES = { shamela: 'shamela', badia: 'badia', turath: 'turath' };
  const idStr = String(book.id || '');
  const pre = (idStr.match(/^([a-z]+)-/) || [])[1] || '';
  const textSrc = String(book.source || book.text_source || '').toLowerCase() || (TEXT_SOURCES[pre] ? pre : '');
  const isShamela = !!textSrc && !!TEXT_SOURCES[textSrc];
  if (isShamela) {
    const sid = idStr.slice(textSrc.length + 1);
    btns.push((window.FHDL||function(h,l){return '<a class="btn bp" href="'+h+'">'+(l||'حمّل PDF')+'</a>';})('print.html?id=' + encodeURIComponent(sid) + '&src=' + encodeURIComponent(textSrc), 'حمّل PDF', { newTab: false }));
  } else if (book.pdfLo && imgPdfSource(book)) {
    btns.push('<button type="button" class="btn bp" id="imgpdfbtn">حمّل PDF</button>');
  } else if (book.pdfLo) {
    btns.push((window.FHDL||function(h,l){return '<a class="btn bp" href="'+h+'">'+(l||'حمّل PDF')+'</a>';})(esc(book.pdfLo), /صورة|صور|jpg|jpeg|png|tif/i.test(String(book.pdfLo)) ? 'حمّل الصور' : 'حمّل PDF'));
  }


  if (!isShamela && !book.pdfLo) btns.push('<span class="ab-badge" role="note">مصدر الملف غير متاح حاليًا</span>');
  if (book.handle && !isShamela) btns.push('<a class="ab-badge mint" href="' + esc(book.handle) + '" target="_blank" rel="noopener">صفحة الكتاب في المكتبة</a>');
  $('dl').innerHTML = btns.join('') + srcChip(book.provider);

  // مخطوط صور: الـPDF بيتجمّع في متصفح الزائر من صور الصفحات
  const ipb = document.getElementById('imgpdfbtn');
  if (ipb) ipb.addEventListener('click', async () => {
    ipb.disabled = true;
    ipb.textContent = 'بيجهّز…';
    try {
      const plan = await planPdf(book);
      if (!plan || !plan.ok) { ipb.textContent = 'الملف مش متاح دلوقتي'; ipb.disabled = false; return; }
      const parts = partsOf(plan.pages);
      if (parts > 1) {
        const box = document.createElement('span');
        box.className = 'imgpdf-parts';
        box.style.cssText = 'display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap';
        let opts = '';
        for (let i = 1; i <= parts; i++) opts += '<option value="' + i + '">' + i + '</option>';
        box.innerHTML = '<span style="font-size:.9em">الملف ' + parts + ' أجزاء · الجزء</span>'
          + '<select class="imgpdf-part" aria-label="اختيار الجزء">' + opts + '</select>'
          + '<button type="button" class="btn bp imgpdf-go">حمّل</button>';
        ipb.replaceWith(box);
        const go = box.querySelector('.imgpdf-go');
        const sel = box.querySelector('.imgpdf-part');
        const run = async () => {
          go.disabled = true; sel.disabled = true;
          const part = parseInt(sel.value, 10) || 1;
          go.textContent = 'بيتجمّع…';
          const res = await downloadPdf(book, part, (d, t) => { go.textContent = d + '/' + t; });
          go.disabled = false; sel.disabled = false;
          go.textContent = res.ok ? 'حمّل' : 'مش متاح';
        };
        go.addEventListener('click', run);
        return;
      }
      const res = await downloadPdf(book, 1, (d, t) => { ipb.textContent = 'بيتجمّع… ' + d + '/' + t; });
      ipb.disabled = false;
      ipb.textContent = res.ok ? 'حمّل PDF' : 'الملف مش متاح دلوقتي';
    } catch (e) {
      ipb.disabled = false;
      ipb.textContent = 'الملف مش متاح دلوقتي';
    }
  });

  const mk = document.getElementById('mkpdf');
  if (mk && isShamela) mk.hidden = true;
  if (mk) mk.addEventListener('click', async () => {
    const { downloadRecordPdf } = await import('./pdfimg.js?v=2849425d5e');
    await downloadRecordPdf(book, '');
  });

  // كتب تانية من نفس المكتبة
  const more = await window.__booksByProvider(book.provider, book.id, 6);
  $('more').innerHTML = more.map(b =>
    '<article class="art-card"><h3><a href="book.html?id=' + encodeURIComponent(b.id) + '"><bdi>' + esc(b.title) + '</bdi></a></h3>'
    + '<p class="ab-auth"><bdi>' + esc(b.author || '') + '</bdi></p>'
    + '<p class="ab-meta"><bdi>' + esc([b.publisher, b.date].filter(Boolean).join(' · ')) + '</bdi></p></article>').join('')
    || '<p class="bk-note">لا توجد كتب أخرى من المكتبة نفسها في الفهرست.</p>';
}

main();
