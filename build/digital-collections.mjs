const groups = [
  ['khanji','وثائق الخانجي','Maktabat Al-Khanji Documents Collection'],
  ['student-newspapers','صحف الطلاب','AUC Student Newspapers'],
  ['postcards','بطاقات بريدية','Egyptian Postcards Collection'],
  ['revolution','توثيق الثورة','University on the Square: Documenting Egypt 21st Century Revolution'],
  ['maps','خرائط','Maps Historical Collection'],
  ['minutes','محاضر مجلس الأمناء','AUC Board of Trustees and Administrative Meeting Minutes'],
  ['other','مجموعات أخرى',''],
];
const safeUrl = s => { try { const u = new URL(s); return ['http:', 'https:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };
export function writeDigitalCollections(rows, { write, head, header, footer, esc, num, BASE }) {
  const by = new Map(groups.map(([k])=>[k,[]]));
  const lookup = Object.create(null);
  for (const r of rows) {
    const g = groups.find(x => x[2] && x[2] === r.collection) || groups.at(-1);
    by.get(g[0]).push(r);
  }
  const page = (file, title, rel, html) => write(file, head({title,desc:'تصفح مجموعات الفهرست الرقمية وروابطها لدى المصدر.',canonical:`${BASE}/${file}`,rel}) + header(rel,'digital-collections.html') + html + footer(rel,'digital-collections.html'));
  if (!rows.length) return;
  page('digital-collections.html','مجموعات رقمية','',`<main class="wrap"><div class="sh"><div><h1>مجموعات رقمية</h1><p>${num(rows.length)} سجل في الفهرس، منها ${num(rows.filter(r=>r.record_type==='document').length)} وثيقة ومحضر. لا تدخل المجموعات في عدّاد الرسائل العلمية.</p></div></div><div class="rel-list">${groups.filter(([k])=>by.get(k).length).map(([k,label])=>`<a class="rel" href="digital-collections/${k}.html"><span class="rel-title">${label}</span><span class="rel-meta">${num(by.get(k).length)} سجل</span></a>`).join('')}</div></main>`);
  for (const [key,label] of groups) {
    const items = by.get(key), batch = 80, n = Math.ceil(items.length/batch);
    const filename = i => `digital-collections/${key}${i>0 ? `-${i+1}`:''}.html`;
    for(let i=0;i<n;i++) {
      const file=filename(i);
      const blocks=items.slice(i*batch,(i+1)*batch).map(r=>{
        lookup[r.id]=`${file}#${encodeURIComponent(r.id)}`;
        const href=safeUrl(r.url)||safeUrl(r.download);
        return `<article class="panel" id="${esc(r.id)}"><h2 dir="auto">${esc(r.title)}</h2><p>${esc(r.collection)}${r.year ? ' · '+esc(r.year):''}${r.pages ? ' · '+esc(r.pages)+' صفحة':''}</p>${href?`<a class="btn bp" href="${esc(href)}" rel="noopener" target="_blank">${r.file_type==='image_pages'?'عرض الصور في المصدر':'فتح السجل في المصدر'}</a>`:''}</article>`;
      }).join('');
      const pager=`<nav class="rel-list" aria-label="صفحات المجموعة">${i?`<a class="rel" href="../${filename(i-1)}">السابق</a>`:''}<span>${num(i+1)} / ${num(n)}</span>${i+1<n?`<a class="rel" href="../${filename(i+1)}">التالي</a>`:''}</nav>`;
      page(file,label,'../',`<main class="wrap-sm"><p><a href="../digital-collections.html">مجموعات رقمية</a></p><h1>${label}</h1><p>${num(items.length)} سجل في الفهرس</p>${pager}${blocks}${pager}</main>`);
    }
  }
  write('data/digital-collection-routes.json', JSON.stringify(lookup));
}
