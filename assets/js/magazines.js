// فلترة قائمة المجلات: كل الصفوف موجودة في الصفحة، والبحث يخفي غير المطابق.
// نفس قاعدة العدّ اللي في كارت «المجلات» (tokenize + variants + norm من text.js).
import { tokenize, variants, norm } from './text.js?v=0db7e756c7';

const rows = [].slice.call(document.querySelectorAll('.mag-row'));
const nameEls = rows.map(function (r) { return r.querySelector('.mag-name'); });
const names = rows.map(function (r) {
  const n = r.querySelector('.mag-name');
  return norm(n ? n.textContent : r.textContent);
});
const rawNames = nameEls.map(function (n) { return n ? n.textContent : ''; });

// تظليل الكلمة المطابقة في اسم المجلة — نفس منطق wordsHighlight
const escHtml = function (v) {
  return String(v).replace(/[&<>"']/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
  });
};
function markWords(text, toks) {
  if (!text) return '';
  return String(text).split(/([^\p{L}\p{N}]+)/u).map(function (p) {
    const n = norm(p);
    if (!n) return escHtml(p);
    const hit = toks.some(function (t) {
      return n === t || (t.length >= 3 && n.startsWith(t)) || (t.length >= 3 && variants(n).includes(t));
    });
    return hit ? '<mark>' + escHtml(p) + '</mark>' : escHtml(p);
  }).join('');
}
const SAMPLE = 20;
let sample = new Set();

function resample() {
  const idx = rows.map(function (_, i) { return i; });
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = idx[i]; idx[i] = idx[j]; idx[j] = t;
  }
  sample = new Set(idx.slice(0, SAMPLE));
}

function apply(q) {
  const toks = [...new Set(tokenize(q))];
  if (!toks.length) {
    rows.forEach(function (r, i) {
      r.style.display = sample.has(i) ? '' : 'none';
      if (nameEls[i]) nameEls[i].textContent = rawNames[i];
    });
    return;
  }
  rows.forEach(function (r, i) {
    const ok = toks.every(function (t) {
      return variants(t).some(function (v) { return names[i].includes(v); });
    });
    r.style.display = ok ? '' : 'none';
    if (nameEls[i]) nameEls[i].innerHTML = ok ? markWords(rawNames[i], toks) : rawNames[i];
  });
}

if (rows.length) {
  resample();
  apply('');
  const mq = document.getElementById('mq');
  if (mq) {
    mq.addEventListener('input', function () { apply(mq.value); });
    const q = new URLSearchParams(location.search).get('q');
    if (q) { mq.value = q; apply(q); }
  }
}
