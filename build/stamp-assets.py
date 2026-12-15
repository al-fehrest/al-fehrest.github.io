"""وحّد ?v= لملفات site.css/page.js/search.js/text.js/families.js على كل صفحات HTML
بنفس هاش ASSET_V اللي build.mjs بيحسبه — عشان مفيش صفحة تفضل على نسخة قديمة في الكاش."""
import hashlib, glob, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = ['assets/css/site.css', 'assets/js/search.js', 'assets/js/page.js',
         'assets/js/text.js', 'assets/js/families.js']
h = hashlib.sha1()
for f in FILES:
    with open(os.path.join(ROOT, f), 'rb') as fh:
        h.update(fh.read())
V = h.hexdigest()[:10]
NAMES = ['site.css', 'search.js', 'page.js', 'text.js', 'families.js']
pat = re.compile(r'(' + '|'.join(re.escape(n) for n in NAMES) + r')\?v=[0-9a-z]+')
changed = 0
for p in sorted(glob.glob(os.path.join(ROOT, '*.html'))):
    s = open(p, encoding='utf-8').read()
    new, n = pat.subn(lambda m: m.group(1) + '?v=' + V, s)
    if n and new != s:
        open(p, 'w', encoding='utf-8').write(new)
        changed += 1
print('stamp-assets: v=' + V + ' on ' + str(changed) + ' pages')
