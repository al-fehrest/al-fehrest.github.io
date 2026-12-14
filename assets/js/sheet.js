// Record data sheet: one template for every generated PDF (print -> save as PDF).
import { byDoi, abstractOf } from './artdata.js';

function decodeEnt(v) {
  let t = String(v == null ? '' : v);
  const named = { amp: '&', quot: '"', apos: "'", nbsp: '\u00a0', lt: '<', gt: '>' };
  for (let pass = 0; pass < 5; pass++) {
    const before = t;
    t = t.replace(/&#x([0-9a-fA-F]+);/g, (m, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return m; } });
    t = t.replace(/&#(\d+);/g, (m, d) => { try { return String.fromCodePoint(Number(d)); } catch (e) { return m; } });
    t = t.replace(/&(amp|quot|apos|nbsp|lt|gt);/gi, (m, n) => named[n.toLowerCase()]);
    if (t === before) break;
  }
  return t;
}
const esc = s => decodeEnt(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);
const SITE = 'https://osamafwz.github.io/alfihrist/';

const saneVal = (k, v) => {
  const s = String(v == null ? '' : v).trim();
  if (!s) return false;
  if (/^0\s*[-–]\s*0$/.test(s)) return false;          // صفحات 0-0
  if (/^0+$/.test(s)) return false;                      // أصفار
  if (k === 'السنة' || k === 'سنة النشر') {
    const y = parseInt(s, 10);
    if (!Number.isFinite(y) || y < 1000 || y > 2026) return false;  // سنة مستقبلية أو غير منطقية
  }
  return true;
};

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
  const absEl = $('abs');
  if (abs) { absEl.textContent = ab; if (absEl.parentElement) absEl.parentElement.hidden = false; }
  else { absEl.textContent = ''; if (absEl.parentElement) absEl.parentElement.hidden = true; }
  const link = a.landing || (a.doi ? 'https://doi.org/' + a.doi : '');
  $('foot').innerHTML = (link ? 'المصدر: <a href="' + esc(link) + '">' + esc(link) + '</a> · ' : '')
    + 'الفهرست: <a href="' + SITE + '">' + SITE + '</a>';
  $('dl').addEventListener('click', () => window.print());
  if (p.get('print') === '1') setTimeout(() => window.print(), 700);
}
init();
