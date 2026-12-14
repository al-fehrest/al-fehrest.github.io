// تحميل سجل كتاب واحد + مجموعة كتب من نفس المكتبة، من شرائح data/books/meta.
const cache = new Map();
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const nf = n => Number(n || 0).toLocaleString('ar-EG');
const FIELDS = ['id', 'title', 'author', 'publisher', 'place', 'date', 'language', 'pages', 'subject', 'handle', 'pdfLo', 'pdfHi', 'provider', 'sizes'];

function load(u) {
  if (!cache.has(u)) cache.set(u, fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null));
  return cache.get(u);
}
const toObj = a => { const o = {}; FIELDS.forEach((f, i) => { o[f] = a[i] === undefined ? '' : a[i]; }); return o; };

let idmap = null;
window.__bookById = async id => {
  if (!idmap) idmap = await load('data/books/idmap.json');
  const ref = idmap && idmap[id];
  if (!ref) return null;
  const [shard, idx] = ref.split(':');
  const d = await load('data/books/meta/' + shard + '.json');
  const row = d && d[Number(idx)];
  return row ? toObj(row) : null;
};

let latest = null;
window.__booksByProvider = async (provider, exceptId, n) => {
  if (!latest) latest = await load('data/books/manifest.json');
  const picks = [];
  const pool = (latest && latest.latest) || [];
  for (const row of pool) {
    const b = Array.isArray(row) ? toObj(row) : row;
    if (b.id === exceptId) continue;
    if (provider && b.provider !== provider) continue;
    picks.push(b);
    if (picks.length >= n) break;
  }
  return picks;
};
