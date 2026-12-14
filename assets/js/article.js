// Single article page: article.html?doi=...
import { byDoi, abstractOf, manifest } from './artdata.js';
import { downloadRecordPdf, hasArabic } from './pdf.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);

function setMeta(title, desc) {
  document.title = title;
  const put = (sel, attr, val) => {
    let el = document.querySelector(sel);
    if (!el) { el = document.createElement('meta'); el.setAttribute(attr.split('=')[0], attr.split('=')[1].replace(/"/g, '')); document.head.appendChild(el); }
    el.setAttribute('content', val);
  };
  const og = (prop, val) => {
    let el = document.querySelector('meta[property="' + prop + '"]');
    if (!el) { el = document.createElement('meta'); el.setAttribute('property', prop); document.head.appendChild(el); }
    el.setAttribute('content', val);
  };
  const md = document.querySelector('meta[name="description"]');
  if (md) md.setAttribute('content', desc);
  og('og:title', title); og('og:description', desc); og('og:type', 'article');
}

function facts(a) {
  const rows = [
    ['المجلة', a.journal], ['ISSN', a.issn], ['المجلد', a.volume], ['العدد', a.issue],
    ['الصفحات', a.pages], ['السنة', a.year], ['النوع', a.type], ['الاستشهادات', a.citations], ['DOI', a.doi]
  ].filter(r => r[1]);
  return rows.map(([k, v]) => {
    if (k === 'DOI') {
      const href = a.landing || ('https://doi.org/' + a.doi);
      return '<dt>' + k + '</dt><dd><a href="' + esc(href) + '" target="_blank" rel="noopener" style="direction:ltr;display:inline-block">' + esc(v) + '</a></dd>';
    }
    return '<dt>' + k + '</dt><dd>' + esc(v) + '</dd>';
  }).join('');
}

async function init() {
  const doi = (new URLSearchParams(location.search).get('doi') || '').trim();
  if (!doi) { $('title').textContent = 'مفيش مقال محدد'; return; }
  const a = await byDoi(doi);
  if (!a) {
    $('title').textContent = 'المقال مش موجود';
    $('auth').textContent = 'الـDOI: ' + doi;
    return;
  }
  const head = a.title + (a.journal ? ' — ' + a.journal : '') + ' | الفهرست';
  setMeta(head, [a.title, a.authors, a.journal, a.year].filter(Boolean).join(' — '));
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', 'https://osamafwz.github.io/alfihrist/article.html?doi=' + encodeURIComponent(a.doi));
  $('title').textContent = a.title;
  $('auth').innerHTML = '<bdi>' + esc(a.authors || '') + '</bdi>';
  $('crumb').textContent = a.journal || 'مقالة';
  const pdf = $('pdf'), land = $('land');
  if (a.pdf) { pdf.href = a.pdf; }
  else {
    pdf.textContent = 'ملف بيانات السجل (PDF)';
    pdf.classList.add('alt');
    pdf.removeAttribute('href');
    pdf.setAttribute('role', 'button');
    pdf.style.cursor = 'pointer';
    pdf.addEventListener('click', async ev => {
      ev.preventDefault();
      const ab = await abstractOf(a.doi);
      if (hasArabic(a.title, a.authors, ab)) { window.open('sheet.html?doi=' + encodeURIComponent(a.doi) + '&print=1', '_blank'); return; }
      downloadRecordPdf(a, ab);
    });
  }
  land.href = a.landing || ('https://doi.org/' + a.doi);
  $('facts').innerHTML = facts(a);
  const ab = await abstractOf(a.doi);
  $('abs').textContent = ab || 'الملخص لسه مش متاح للمقالة دي — بيتضاف على دفعات من OpenAlex.';
  const same = $('same');
  if (same) {
    const mf = await manifest();
    same.innerHTML = mf
      ? '<p class="ab-meta">إجمالي المقالات المفهرسة: ' + mf.count.toLocaleString('ar-EG') + ' في ' + mf.journalCount.toLocaleString('ar-EG') + ' مجلة. <a href="articles.html?journal=' + encodeURIComponent(a.journal || '') + '">كل مقالات ' + esc(a.journal || 'المجلة') + '</a></p>'
      : '';
  }
}
init();
