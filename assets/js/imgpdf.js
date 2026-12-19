// imgpdf.js — PDF من صور صفحات المخطوط، يتجمّع في متصفح الزائر.
// مفيش أي ملف مخزّن عندنا: الصور بتتجاب من مصدرها لحظة الطلب، والـPDF بيتولّد هنا.
//
// وضعان:
//   proxy  — الصور بتعدّي على عامل Cloudflare (eshia و OPenn: مصدرهم بيرفض المتصفح مباشرة أو بيخلط المحتوى).
//   direct — المتصفح بيجيب المانيفست والصور من المصدر نفسه (e-codices و Gallica: مصدرهم بيسمح CORS وبيرفض شبكة العامل).

const API = 'https://alfihrist-imgpdf.osamafawzy457.workers.dev';
const PARTSIZE = 60;      // صفحة في الملف الواحد
const MAXW = 1240;        // أقصى عرض للصورة داخل الـPDF (px)
const QUALITY = 0.82;
const A4W = 595.28;

export function imgPdfSource(rec) {
  if (!rec) return null;
  const u = String(rec.pdfLo || rec.pdf_lo || rec.pdfHi || rec.pdf_hi || '');
  if (!u) return null;
  let h = '';
  try { h = new URL(u).hostname.toLowerCase(); } catch (e) { return null; }
  if (h.endsWith('eshia.ir')) return { mode: 'proxy', src: 'eshia', u };
  if (h.endsWith('openn.org') || h.endsWith('openn.library.upenn.edu')) return { mode: 'proxy', src: 'openn', u };
  if (h.endsWith('e-codices.unifr.ch') || h.endsWith('e-codices.ch')) return { mode: 'direct', src: 'ecodices', u };
  if (h.endsWith('gallica.bnf.fr') || h.endsWith('bnf.fr')) return { mode: 'direct', src: 'gallica', u };
  return null;
}

function manifestUrl(src, u) {
  const s = String(u);
  if (/manifest/i.test(s)) return s;
  if (src === 'ecodices') {
    const m = s.match(/e-codices\.(?:unifr\.ch|ch)\/(?:[a-z]{2}\/)?([^/?#]+)/i);
    if (m) return 'https://www.e-codices.unifr.ch/metadata/iiif/' + m[1] + '/manifest.json';
  }
  if (src === 'gallica') {
    const m = s.match(/ark:\/12148\/([a-z0-9]+)/i);
    if (m) return 'https://gallica.bnf.fr/iiif/ark:/12148/' + m[1] + '/manifest.json';
  }
  return s;
}

function serviceImg(svc, src) {
  const base = String(svc).replace(/\/$/, '');
  return src === 'gallica' ? base + '/full/!' + MAXW + ',/0/native.jpg' : base + '/full/!' + MAXW + ',/0/default.jpg';
}

function canvases(m, src) {
  const out = [];
  const seqs = (m.sequences && m.sequences[0] && m.sequences[0].canvases) || m.items || [];
  for (const c of seqs) {
    try {
      if (c.images && c.images[0]) {
        const res = c.images[0].resource || {};
        const sv = res.service && (res.service['@id'] || (Array.isArray(res.service) ? res.service[0] && res.service[0]['@id'] : ''));
        out.push(sv ? serviceImg(sv, src) : res['@id']);
      } else if (c.items && c.items[0]) {
        const b = (c.items[0].items && c.items[0].items[0] && c.items[0].items[0].body) || {};
        const sv = b.service && (Array.isArray(b.service) ? b.service[0] && b.service[0].id : b.service.id);
        out.push(sv ? serviceImg(sv, src) : b.id);
      }
    } catch (e) { /* skip */ }
  }
  return out.filter(Boolean);
}

// ---------- خطة التحميل ----------
export async function planPdf(rec) {
  const s = imgPdfSource(rec);
  if (!s) return null;
  if (s.mode === 'proxy') {
    const r = await fetch(API + '/api/book?u=' + encodeURIComponent(s.u), { cache: 'no-store' });
    const j = await r.json();
    if (!j.ok || !j.pages) return { ok: false, error: j.error || 'no_pages', source: s };
    return { ok: true, source: s, pages: j.pages, volumes: j.volumes || [1], vol: j.vol || 1,
      title: rec.title || j.title || '', author: rec.author || '' };
  }
  const mu = manifestUrl(s.src, s.u);
  const r = await fetch(mu, { mode: 'cors' });
  if (!r.ok) return { ok: false, error: 'manifest_' + r.status, source: s };
  const m = await r.json();
  const imgs = canvases(m, s.src);
  if (!imgs.length) return { ok: false, error: 'no_pages', source: s };
  return { ok: true, source: s, pages: imgs.length, images: imgs, vol: 1, volumes: [1],
    title: rec.title || '', author: rec.author || '' };
}

export function partsOf(pages) { return Math.max(1, Math.ceil(pages / PARTSIZE)); }

// ---------- بناء PDF ----------
function b64(u8) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(s);
}

function dataUrlToBytes(d) {
  const bin = atob(String(d).split(',')[1]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function imagesToPdf(pages) {           // pages: [{bytes, w, h}]  w/h in points
  const chunks = [], off = [];
  let len = 0;
  const enc = new TextEncoder();
  const push = u => { chunks.push(u); len += u.length; };
  const obj = (id, body, stream) => {
    off[id] = len;
    push(enc.encode(id + ' 0 obj\n' + body + '\n'));
    if (stream) { push(enc.encode('stream\n')); push(stream); push(enc.encode('\nendstream\n')); }
    push(enc.encode('endobj\n'));
  };
  push(enc.encode('%PDF-1.4\n'));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const kids = [];
  let id = 3;
  pages.forEach(p => {
    const pageId = id++, contentId = id++, imgId = id++;
    kids.push(pageId + ' 0 R');
    obj(imgId, '<< /Type /XObject /Subtype /Image /Width ' + p.pw + ' /Height ' + p.ph +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.bytes.length + ' >>', p.bytes);
    const content = 'q ' + p.w.toFixed(2) + ' 0 0 ' + p.h.toFixed(2) + ' 0 0 cm /Im0 Do Q';
    obj(contentId, '<< /Length ' + content.length + ' >>', enc.encode(content));
    obj(pageId, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + p.w.toFixed(2) + ' ' + p.h.toFixed(2) +
      '] /Resources << /XObject << /Im0 ' + imgId + ' 0 R >> >> /Contents ' + contentId + ' 0 R >>');
  });
  obj(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + kids.join(' ') + '] >>');
  const xrefAt = len;
  let xref = 'xref\n0 ' + id + '\n0000000000 65535 f \n';
  for (let i = 1; i < id; i++) xref += String(off[i] || 0).padStart(10, '0') + ' 00000 n \n';
  push(enc.encode(xref));
  push(enc.encode('trailer\n<< /Size ' + id + ' /Root 1 0 R >>\nstartxref\n' + xrefAt + '\n%%EOF\n'));
  let n = 0;
  for (const c of chunks) n += c.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

function coverPage(title, author) {
  const W = 1240, H = Math.round(W * A4W / 841.89 * 841.89 / A4W); // A4 ratio
  const c = document.createElement('canvas');
  c.width = W; c.height = Math.round(W * 1.4142);
  const x = c.getContext('2d');
  x.fillStyle = '#fffdf8'; x.fillRect(0, 0, c.width, c.height);
  x.direction = 'rtl'; x.textAlign = 'center';
  x.fillStyle = '#12224a';
  x.font = '700 72px "Plex Arabic","Amiri",serif';
  const words = String(title || '').split(/\s+/);
  let line = '', y = c.height * 0.34;
  const lines = [];
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (x.measureText(t).width > c.width - 220) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  for (const L of lines.slice(0, 7)) { x.fillText(L, c.width / 2, y); y += 98; }
  if (author) {
    x.font = '400 44px "Plex Arabic","Amiri",serif';
    x.fillStyle = '#4a5468';
    x.fillText(String(author).slice(0, 90), c.width / 2, y + 70);
  }
  return { dataUrl: c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height };
}

async function toJpeg(url, cors) {
  const r = await fetch(url, cors ? { mode: 'cors' } : {});
  if (!r.ok) throw new Error('img_' + r.status);
  const blob = await r.blob();
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, MAXW / bmp.width);
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
  x.drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  return { dataUrl: c.toDataURL('image/jpeg', QUALITY), pw: w, ph: h };
}

export async function buildPart(plan, part, onProgress) {
  const from = (part - 1) * PARTSIZE + 1;
  const to = Math.min(plan.pages, part * PARTSIZE);
  const total = to - from + 1;
  const pages = [];
  if (part === 1) {
    const cv = coverPage(plan.title || '', plan.author || '');
    pages.push({ bytes: dataUrlToBytes(cv.dataUrl), w: A4W, h: A4W * cv.h / cv.w, pw: cv.w, ph: cv.h });
  }
  const cors = plan.source.mode === 'direct';
  let done = 0;
  const queue = [];
  for (let n = from; n <= to; n++) queue.push(n);
  const results = new Array(total);
  const worker = async () => {
    while (queue.length) {
      const n = queue.shift();
      const url = plan.source.mode === 'proxy'
        ? API + '/img?u=' + encodeURIComponent(plan.source.u) + '&v=' + (plan.vol || 1) + '&n=' + n
        : plan.images[n - 1];
      for (let attempt = 0; attempt < 3; attempt++) {
        try { results[n - from] = await toJpeg(url, cors); break; }
        catch (e) { if (attempt === 2) throw e; await new Promise(r => setTimeout(r, 600 * (attempt + 1))); }
      }
      done++;
      if (onProgress) onProgress(done, total);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  for (const r of results) {
    if (!r) continue;
    pages.push({ bytes: dataUrlToBytes(r.dataUrl), w: A4W, h: A4W * r.ph / r.pw, pw: r.pw, ph: r.ph });
  }
  return imagesToPdf(pages);
}

export async function downloadPdf(rec, part, onProgress) {
  const plan = await planPdf(rec);
  if (!plan || !plan.ok) return { ok: false, error: (plan && plan.error) || 'unsupported' };
  const bytes = await buildPart(plan, part || 1, onProgress);
  const name = (String(rec.title || rec.id || 'manuscript').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 70) || 'manuscript')
    + (partsOf(plan.pages) > 1 ? ' - ' + (part || 1) : '') + '.pdf';
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
  return { ok: true, pages: plan.pages, parts: partsOf(plan.pages), bytes: bytes.length };
}
