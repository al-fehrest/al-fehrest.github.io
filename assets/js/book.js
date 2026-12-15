// صفحة تفاصيل كتاب واحد: book.html?id=...
import { esc, nf, cleanTitle, cleanPublisher, cleanDate } from './bookdata.js?v=20261214u';
import { setJsonLd, peopleList, langCode } from './jsonld.js';
import { srcChip } from './srcbox.js';

const $ = id => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id') || '';

function row(label, value) {
  if (!value) return '';
  return '<div class="bk-row"><dt>' + label + '</dt><dd><bdi>' + esc(value) + '</bdi></dd></div>';
}

async function main() {
  const r0 = document.getElementById('rows');
  if (r0 && !r0.children.length) r0.innerHTML = '<div class="bk-row"><dt>الحالة</dt><dd>جارٍ تحميل بيانات الكتاب…</dd></div>';
  if (!id) { $('title').textContent = 'مفيش كتاب محدد'; return; }
  const book = await window.__bookById(id);
  if (!book) {
    $('title').textContent = 'الكتاب مش موجود';
    $('who').textContent = '';
    $('rows').innerHTML = '<div class="bk-row"><dt>ملاحظة</dt><dd>مفيش سجل بالمعرّف ده. جرّب ترجع لصفحة الكتب وتفتح الكتاب من نتايج البحث.</dd></div>';
    return;
  }
  document.title = book.title + ' · الفهرست';
  $('crumb').textContent = book.title.slice(0, 40);
  $('title').innerHTML = '<bdi>' + esc(cleanTitle(book.title)) + '</bdi>';
  $('who').innerHTML = book.author ? '<bdi>' + esc(book.author) + '</bdi>' : '';
  $('rows').innerHTML = [
    row('المؤلف', book.author),
    row('الناشر', cleanPublisher(book.publisher)),
    row('مكان النشر', cleanPublisher(book.place)),
    row('تاريخ النشر', cleanDate(book.date)),
    row('اللغة', book.language),
    row('الموضوع', book.subject),
    row('عدد الصفحات', book.pages),
    row('المكتبة المزوّدة', book.provider)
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
  const isShamela = /^shamela-/.test(book.id || '');
  if (isShamela) {
    const sid = String(book.id).replace('shamela-', '');
    btns.push('<a class="ab-pdf gold" href="print.html?id=' + encodeURIComponent(sid) + '">حمّل PDF</a>');
  } else if (book.pdfLo) {
    btns.push('<a class="ab-pdf" href="' + esc(book.pdfLo) + '" target="_blank" rel="noopener">تحميل PDF (حجم صغير)</a>');
  }


  if (book.handle && !isShamela) btns.push('<a class="ab-badge mint" href="' + esc(book.handle) + '" target="_blank" rel="noopener">صفحة الكتاب في المكتبة</a>');
  $('dl').innerHTML = btns.join('') + srcChip(book.provider);

  const mk = document.getElementById('mkpdf');
  if (mk && isShamela) mk.hidden = true;
  if (mk) mk.addEventListener('click', async () => {
    const { downloadRecordPdf } = await import('./pdfimg.js?v=20261214n');
    await downloadRecordPdf(book, '');
  });

  // كتب تانية من نفس المكتبة
  const more = await window.__booksByProvider(book.provider, book.id, 6);
  $('more').innerHTML = more.map(b =>
    '<article class="art-card"><h3><a href="book.html?id=' + encodeURIComponent(b.id) + '"><bdi>' + esc(b.title) + '</bdi></a></h3>'
    + '<p class="ab-auth"><bdi>' + esc(b.author || '') + '</bdi></p>'
    + '<p class="ab-meta"><bdi>' + esc([b.publisher, b.date].filter(Boolean).join(' · ')) + '</bdi></p></article>').join('')
    || '<p class="bk-note">مفيش كتب تانية من نفس المكتبة في الفهرست.</p>';
}

main();
