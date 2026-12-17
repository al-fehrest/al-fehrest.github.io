// فلترة قائمة المجلات: كل الصفوف موجودة في الصفحة، والبحث يخفي غير المطابق.
// نفس قاعدة العدّ اللي في كارت «المجلات» (tokenize + variants + norm من text.js).
import { tokenize, variants, norm } from './text.js?v=7213fb364c';

const rows = [].slice.call(document.querySelectorAll('.mag-row'));
// نفس كارت السجل: شارة النوع فوق، الاسم عنوان، وعدد المقالات سطر بيانات، وزر عرض المقالات.
rows.forEach(function (r) {
  const nm = r.querySelector('.mag-name');
  const ct = r.querySelector('.mag-count');
  const name = nm ? nm.textContent : r.textContent;
  const count = ct ? ct.textContent : '';
  r.classList.add('card');
  r.innerHTML = '<div class="ctop"><h4 class="ct"><bdi class="mag-name"></bdi></h4>'
    + '<div class="badges"><span class="b b-type">مجلة</span></div></div>'
    + (count ? '<div class="cm"><span class="mag-count"></span></div>' : '')
    + '<div class="cf"><span class="cs"></span><div class="ca"><span class="mb dl">عرض المقالات</span></div></div>';
  const n2 = r.querySelector('.mag-name');
  if (n2) n2.textContent = name;
  const c2 = r.querySelector('.mag-count');
  if (c2) c2.textContent = count;
});
const nameEls = rows.map(function (r) { return r.querySelector('.mag-name'); });
const names = rows.map(function (r) {
  const n = r.querySelector('.mag-name');
  return norm(n ? n.textContent : r.textContent);
});
const rawNames = nameEls.map(function (n) { return n ? n.textContent : ''; });
const escHtml = function (v) {
  return String(v).replace(/[&<>"']/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
  });
};
// تظليل الكلمة المطابقة في اسم المجلة — تطابق حرفي أو مع سابقة «ال/وال/بال…» بس
function markWords(text, toks) {
  if (!text) return '';
  return String(text).split(/([^\p{L}\p{N}]+)/u).map(function (p) {
    const n = norm(p);
    if (!n) return escHtml(p);
    const hit = toks.some(function (t) {
      return n === t || variants(n).includes(t) || variants(t).includes(n);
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
    if (nameEls[i]) nameEls[i].innerHTML = ok ? markWords(rawNames[i], toks) : escHtml(rawNames[i]);
  });
}

const rcEl = document.getElementById('rescount');
const TOTAL = rows.length;
const nf = function (n) { return n.toLocaleString('en-US'); };
const DEFAULT_COUNT = TOTAL.toLocaleString('en-US') + ' مجلة — أعرض 20 عشوائيًا، وابحث بالاسم لإظهار الباقي.';

function refresh(q) {
  apply(q);
  const toks = [...new Set(tokenize(q))].filter(Boolean);
  const shown = rows.filter(function (r) { return r.style.display !== 'none'; }).length;
  if (rcEl) {
    rcEl.innerHTML = toks.length
      ? (shown ? 'عدد المجلات المطابقة: <b>' + nf(shown) + '</b> من ' + nf(TOTAL) + ' مجلة'
               : 'لا توجد مجلات مطابقة لكلمة «' + escHtml(String(q).trim()) + '» — جرّب كلمة أقل.')
      : DEFAULT_COUNT;
  }
  const ml = document.getElementById('ml');
  if (ml) ml.classList.toggle('mag-empty', !!(toks.length && !shown));
}

if (rows.length) {
  resample();
  apply('');
  const mq = document.getElementById('mq');
  if (mq) {
    mq.addEventListener('input', function () { refresh(mq.value); });
    mq.addEventListener('search', function () { refresh(mq.value); });
    const q = new URLSearchParams(location.search).get('q');
    if (q) { mq.value = q; refresh(q); }
  }
}
