// صفحة تفاصيل كتاب واحد: book.html?id=...
import { esc, nf, cleanTitle, cleanPublisher, cleanDate } from './bookdata.js';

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
    row('المكتبة المزوّدة', book.provider),
    row('المعرّف', book.id)
  ].join('');

  const btns = [];
  if (book.pdfLo) btns.push('<a class="ab-pdf read" href="' + esc(book.pdfLo) + '" target="_blank" rel="noopener" style="font-size:16px;padding:12px 22px;font-weight:700">اقرأ الكتاب</a>');
  if (book.pdfHi) btns.push('<a class="ab-pdf alt" href="' + esc(book.pdfHi) + '" target="_blank" rel="noopener">تحميل PDF (جودة عالية)</a>');
  if (!book.pdfLo && !book.pdfHi) btns.push('<button type="button" class="ab-pdf alt" id="mkpdf">ملف بيانات الكتاب (PDF)</button>');
  if (book.handle) btns.push('<a class="ab-badge mint" href="' + esc(book.handle) + '" target="_blank" rel="noopener">صفحة الكتاب في المكتبة</a>');
  $('dl').innerHTML = btns.join('');

  const mk = document.getElementById('mkpdf');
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
    || '<p class="bk-note">مفيش كتب تانية من نفس المكتبة في الفهرس.</p>';
}

main();
