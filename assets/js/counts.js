// أرقام الكتب من المايفست وقت التحميل — بدل ما تتحوّت في الـHTML وقت البناء
// (كانت بتفضل على رقم قديم بعد أي دمج دلتا، فيبان الدمج كأنه مش شغال)
const fmt = (n) => Number(n || 0).toLocaleString('en-US');

(async () => {
  let m = null;
  try {
    const r = await fetch('data/books/manifest.json', { cache: 'no-store' });
    if (!r.ok) return;
    m = await r.json();
  } catch (e) { return; }
  if (!m || !m.count) return;

  // صفحة الكتب: div.meta → [السجلات، المزوّدون، بملف مباشر]
  const meta = document.querySelector('.meta');
  if (meta) {
    const b = meta.querySelectorAll('b');
    if (b[0]) b[0].textContent = fmt(m.count);
    if (b[1] && m.providers) b[1].textContent = fmt(m.providers.length);
    if (b[2] && m.withPdf) b[2].textContent = fmt(m.withPdf);
  }

  // الرئيسية: رقم الكتب في شريط الإحصاءات وكارت عائلة الكتب
  const statBooks = document.querySelector('[data-el="home.stat.books.n"]');
  if (statBooks) statBooks.textContent = fmt(m.count);
  const famNum = document.querySelector('.fam-num');
  if (famNum && /^\s*[\d,]+\s*$/.test(famNum.textContent || '')) famNum.textContent = fmt(m.count);
  const famSub = document.querySelector('.fam-sub');
  if (famSub && m.withPdf && /ملف مباشر/.test(famSub.textContent || '')) {
    famSub.textContent = fmt(m.withPdf) + ' بملف مباشر';
  }
})();
