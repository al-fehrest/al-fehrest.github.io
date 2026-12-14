// Record data sheet: one template for every generated PDF (print -> save as PDF).
import { byDoi, abstractOf } from './artdata.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);
const SITE = 'https://osamafwz.github.io/alfihrist/';

function factsRows(a) {
  const rows = [
    ['المجلة أو المؤتمر', a.journal],
    ['المؤلفون', a.authors],
    ['السنة', a.year],
    ['الصفحات', a.pages],
    ['المجلد / العدد', [a.volume, a.issue].filter(Boolean).join(' / ')],
    ['النوع', a.type],
    ['ISSN', a.issn],
    ['الاستشهادات', a.citations],
    ['DOI', a.doi]
  ].filter(r => r[1]);
  return rows.map(([k, v]) => '<tr><th>' + esc(k) + '</th><td' + (k === 'DOI' || k === 'ISSN' ? ' dir="ltr" style="text-align:left"' : '') + '>' + esc(v) + '</td></tr>').join('');
}

async function init() {
  const p = new URLSearchParams(location.search);
  const doi = (p.get('doi') || '').trim();
  if (!doi) { $('title').textContent = 'مفيش سجل محدد'; return; }
  const a = await byDoi(doi);
  if (!a) { $('title').textContent = 'السجل مش موجود'; return; }
  document.title = a.title + ' — ملف بيانات السجل · الفهرست';
  $('title').textContent = a.title;
  $('auth').textContent = a.authors || '';
  $('facts').innerHTML = factsRows(a);
  const ab = await abstractOf(doi);
  $('abs').textContent = ab || 'الملخص غير متاح لهذا السجل في الفهرس.';
  const link = a.landing || ('https://doi.org/' + a.doi);
  $('foot').innerHTML = 'ده <b>ملف بيانات السجل</b> مش النص الكامل — النص الكامل مش منشور للعامة لهذا السجل. '
    + 'المصدر: <a href="' + esc(link) + '">' + esc(link) + '</a> · '
    + 'الفهرست: <a href="' + SITE + '">' + SITE + '</a>';
  $('dl').addEventListener('click', () => window.print());
  if (p.get('print') === '1') setTimeout(() => window.print(), 700);
}
init();
