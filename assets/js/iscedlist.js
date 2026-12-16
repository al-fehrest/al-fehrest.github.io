// قائمة سجلات مجال ISCED واحد: تحميل + عرض 40 في المرة.
import { loadJSON } from './gz.js';
const holder = document.querySelector('[data-code]');
const code = new URLSearchParams(location.search).get('code') || (holder && holder.getAttribute('data-code')) || '';
const listEl = document.getElementById('isced-list');
const moreEl = document.getElementById('isced-more');
const cntEl = document.getElementById('isced-shown');
const PAGE = 40;
let rows = [], shown = 0;

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => Number(n || 0).toLocaleString('en-US');

function href(r) {
  if (r[0] === 't') return '../thesis.html?id=' + encodeURIComponent(r[1]);
  if (r[0] === 'b') return '../book.html?id=' + encodeURIComponent(r[1]);
  return '../article.html?doi=' + encodeURIComponent(r[1]);
}
const typeLabel = r => (r[0] === 't' ? 'رسالة' : r[0] === 'b' ? 'كتاب' : 'مقالة');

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
  } catch (e) { rows = []; }
  if (!Array.isArray(rows) || !rows.length) {
    listEl.innerHTML = '<li class="isced-row"><span>لا توجد سجلات في هذا المجال.</span></li>';
    if (moreEl) moreEl.style.display = 'none';
    return;
  }
  if (code === 'unc') {
    listEl.insertAdjacentHTML('beforebegin', '<p class="rescount">القائمة مختصرة: أول ' + nf(rows.length) + ' سجل غير مصنّف (العدد الكلي في الأعلى).</p>');
  }
  render();
}
if (moreEl) moreEl.addEventListener('click', render);
init();
