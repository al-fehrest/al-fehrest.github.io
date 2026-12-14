import gzip, json, random, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'tools'))
from reader import iter_records

ROOT = os.path.join(os.path.dirname(__file__), '..')
N = 200
random.seed()

def clean(s, n=180):
    return ' '.join(str(s or '').split())[:n]

def reservoir(gen, make, n=N):
    out = []; seen = 0
    for item in gen:
        seen += 1
        rec = make(item)
        if not rec: continue
        if len(out) < n: out.append(rec)
        else:
            j = random.randrange(seen)
            if j < n: out[j] = rec
    return out

def books():
    def gen():
        with gzip.open(os.path.join(ROOT, 'data/books/books.jsonl.gz'), 'rt', encoding='utf-8') as f:
            for line in f:
                try: yield json.loads(line)
                except Exception: continue
    def make(a):
        if not isinstance(a, list) or len(a) < 3 or not a[0]: return None
        t = clean(a[1], 160)
        if not t: return None
        return {'t': t, 'm': clean(a[2], 80), 'u': 'book.html?id=' + a[0]}
    return reservoir(gen(), make)

def theses():
    def gen():
        for txt in iter_records(os.path.join(ROOT, 'data/theses.json.gz')):
            try: yield json.loads(txt)
            except Exception: continue
    def make(r):
        t = clean(r.get('title'), 160)
        if not t or not r.get('id'): return None
        bits = [clean(r.get('author'), 60), clean(r.get('university'), 60), clean(r.get('year'), 8)]
        return {'t': t, 'm': ' · '.join([b for b in bits if b]), 'u': 'thesis.html?id=' + r['id']}
    return reservoir(gen(), make)

def articles():
    def gen():
        with gzip.open(os.path.join(ROOT, 'data/art/articles.jsonl.gz'), 'rt', encoding='utf-8') as f:
            for line in f:
                try: yield json.loads(line)
                except Exception: continue
    def make(a):
        if not isinstance(a, list) or len(a) < 12 or not a[0]: return None
        t = clean(a[1], 160)
        if not t: return None
        bits = [clean(a[3], 70), clean(a[8], 8)]
        return {'t': t, 'm': ' · '.join([b for b in bits if b]), 'u': 'article.html?doi=' + a[0]}
    return reservoir(gen(), make)

def magazines():
    data = json.load(open(os.path.join(ROOT, 'data/art/journals.json'), encoding='utf-8'))
    rows = []
    for it in data:
        name, cnt = (it[0], it[1]) if isinstance(it, list) else (it.get('name'), it.get('count'))
        if not name: continue
        rows.append({'t': clean(name, 120), 'm': '{:,} مقالة'.format(int(cnt or 0)), 'u': 'articles.html?journal=' + name})
    random.shuffle(rows)
    return rows[:N]

out = {'books': books(), 'theses': theses(), 'articles': articles(), 'magazines': magazines()}
p = os.path.join(ROOT, 'data/picks.json')
json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('picks:', {k: len(v) for k, v in out.items()}, 'bytes', os.path.getsize(p))
