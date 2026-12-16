"""وحّد ?v= لملفات site.css/page.js/search.js/text.js/families.js على كل صفحات HTML
بنفس هاش ASSET_V اللي build.mjs بيحسبه — عشان مفيش صفحة تفضل على نسخة قديمة في الكاش."""
import hashlib, glob, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = ['assets/css/theme.css', 'assets/css/site.css', 'assets/js/site.js', 'assets/js/search.js', 'assets/js/page.js',
         'assets/js/text.js', 'assets/js/families.js',
         'assets/js/book.js', 'assets/js/bookdata.js', 'assets/js/article.js',
         'assets/js/articles.js', 'assets/js/artdata.js', 'assets/js/magazines.js',
         'assets/js/books.js', 'assets/js/patents.js', 'assets/js/jsonld.js',
         'assets/js/gz.js', 'assets/js/md5.js', 'assets/js/facets.js',
         'assets/js/xfam.js', 'assets/js/pdf.js', 'assets/js/pdfimg.js',
         'assets/js/picks.js', 'assets/js/rcard.js']
h = hashlib.sha1()
for f in FILES:
    with open(os.path.join(ROOT, f), 'rb') as fh:
        h.update(fh.read())
V = h.hexdigest()[:10]
NAMES = ['theme.css', 'site.css', 'site.js', 'search.js', 'page.js', 'text.js', 'families.js',
         'book.js', 'bookdata.js', 'article.js', 'articles.js', 'artdata.js',
         'magazines.js', 'books.js', 'patents.js', 'jsonld.js', 'gz.js', 'md5.js',
         'facets.js', 'xfam.js', 'pdf.js', 'pdfimg.js', 'picks.js', 'rcard.js']
pat = re.compile(r'(' + '|'.join(re.escape(n) for n in NAMES) + r')\?v=[0-9a-z]+')
changed = 0
for p in sorted(glob.glob(os.path.join(ROOT, '*.html')) +
                glob.glob(os.path.join(ROOT, 'topic', '*.html')) +
                glob.glob(os.path.join(ROOT, 'uni', '*.html'))):
    s = open(p, encoding='utf-8').read()
    new, n = pat.subn(lambda m: m.group(1) + '?v=' + V, s)
    if n and new != s:
        open(p, 'w', encoding='utf-8').write(new)
        changed += 1
print('stamp-assets: v=' + V + ' on ' + str(changed) + ' pages')
