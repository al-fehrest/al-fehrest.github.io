// قائمة سجلات مجال ISCED واحد: تحميل + عرض 40 في المرة.
import { loadJSON } from './gz.js';
const holder = document.querySelector('[data-code]');
const code = new URLSearchParams(location.search).get('code') || (holder && holder.getAttribute('data-code')) || '';
const listEl = document.getElementById('isced-list');
const moreEl = document.getElementById('isced-more');
const cntEl = document.getElementById('isced-shown');
const PAGE = 24;
let all = [], kind = '';
let rows = [], shown = 0;

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => Number(n || 0).toLocaleString('en-US');

function href(r) {
  if (r[0] === 't') return '../thesis.html?id=' + encodeURIComponent(r[1]);
  if (r[0] === 'b') return '../book.html?id=' + encodeURIComponent(r[1]);
  return '../article.html?doi=' + encodeURIComponent(r[1]);
}
const typeLabel = r => (r[0] === 't' ? 'رسالة' : r[0] === 'b' ? 'كتاب' : 'مقالة');

function setKind(k) {
  kind = k; rows = k ? all.filter(r => r[0] === k) : all; shown = 0; listEl.innerHTML = '';
  document.querySelectorAll('.isced-chip').forEach(b => b.classList.toggle('on', b.getAttribute('data-k') === k));
  render();
}
function chips() {
  const cnt = { t: 0, b: 0, a: 0 }; all.forEach(r => { cnt[r[0]]++; });
  const L = [['', 'الكل', all.length], ['t', 'رسائل', cnt.t], ['b', 'كتب', cnt.b], ['a', 'مقالات', cnt.a]].filter(x => x[0] === '' || x[2] > 0);
  if (L.length < 3) return;
  const bar = document.createElement('div'); bar.className = 'isced-chips';
  bar.innerHTML = L.map(x => '<button type="button" class="isced-chip' + (x[0] === '' ? ' on' : '') + '" data-k="' + x[0] + '">' + x[1] + ' (' + nf(x[2]) + ')</button>').join('');
  listEl.parentNode.insertBefore(bar, listEl);
  bar.addEventListener('click', e => { const b = e.target.closest('.isced-chip'); if (b) setKind(b.getAttribute('data-k')); });
}
function render() {
  const next = rows.slice(shown, shown + PAGE);
  listEl.insertAdjacentHTML('beforeend', next.map(r =>
    '<li class="isced-row"><a href="' + href(r) + '" dir="auto"><bdi>' + esc(r[2]) + '</bdi></a>'
    + '<span class="isced-meta"><span class="tag">' + typeLabel(r) + '</span>' + (r[3] ? '<span>' + esc(r[3]) + '</span>' : '') + '</span></li>'
  ).join(''));
  shown += next.length;
  if (cntEl) cntEl.textContent = nf(shown) + ' من ' + nf(rows.length);
  if (moreEl) moreEl.style.display = shown < rows.length ? 'block' : 'none';
}

async function init() {
  if (!listEl) return;
  try {
    const data = await loadJSON('../data/isced/' + encodeURIComponent(code) + '.json');
    rows = Array.isArray(data) ? data : [];
    all = rows;
  } catch (e) { rows = []; }
  if (!Array.isArray(rows) || !rows.length) {
    listEl.innerHTML = '<li class="isced-row"><span>لا توجد سجلات في هذا المجال.</span></li>';
    if (moreEl) moreEl.style.display = 'none';
    return;
  }
  if (code === 'unc') {
    listEl.insertAdjacentHTML('beforebegin', '<p class="rescount">القائمة مختصرة: أول ' + nf(rows.length) + ' سجل غير مصنّف (العدد الكلي في الأعلى).</p>');
  }
  chips();
  render();
}
if (moreEl) moreEl.addEventListener('click', render);
init();
