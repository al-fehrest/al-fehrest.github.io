// تحميل سجل كتاب واحد + مجموعة كتب من نفس المكتبة، من شرائح data/books/meta.
import { loadJSON } from './gz.js';
export function decodeEnt(v) {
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
export const esc = s => decodeEnt(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const nf = n => Number(n || 0).toLocaleString('ar-EG');
const FIELDS = ['id', 'title', 'author', 'publisher', 'place', 'date', 'language', 'pages', 'subject', 'handle', 'pdfLo', 'pdfHi', 'provider', 'sizes'];

const load = loadJSON;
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


// ===== تنظيف العرض =====
const PUB_PLACEHOLDER = {
  'publisher not identified': 'غير محدد',
  'place of publication not identified': 'غير محدد',
  'date of publication not identified': '',
  's.n.': 'د.ن.', 's.l.': 'د.م.', 'n.p.': 'د.ن.'
};

export function cleanPublisher(v) {
  const t = String(v || '').trim();
  const k = t.toLowerCase().replace(/[.\s]+$/, '');
  if (PUB_PLACEHOLDER[k] !== undefined) return PUB_PLACEHOLDER[k];
  return t.replace(/[\s:=،,.;\-–—/]+$/u, '');
}

export function cleanTitle(v) {
  return String(v || '').replace(/[\s:=،,.;\-–—/]+$/u, '').trim();
}

export function cleanDate(v) {
  const t = String(v || '').trim();
  if (!t) return '';
  const nums = (t.match(/\d{3,4}/g) || []).map(Number).filter(n => n > 500 && n < 2100);
  const uniq = [...new Set(nums)];
  if (uniq.length >= 2) {
    const a = uniq[0], b = uniq[1];
    const hijri = a < 1500 ? a : (b < 1500 ? b : null);
    const greg = a >= 1500 ? a : (b >= 1500 ? b : null);
    if (hijri && greg) return hijri + ' هـ / ' + greg + ' م';
  }
  if (uniq.length === 1) return uniq[0] < 1500 ? uniq[0] + ' هـ' : uniq[0] + ' م';
  return t;
}
