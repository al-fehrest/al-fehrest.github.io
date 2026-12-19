#!/usr/bin/env python3
"""فهرس عدّ الأعمال لكل كلمة: data/books/ixc/<shard>.json = {كلمة: عدد الأعمال}

بدل ما المتصفح يفتح خرائط work لكل شظية فيها نتيجة (بطيء جدًا للكلمات الشائعة)،
العدّ بيتحسب مرة واحدة وقت البناء.
"""
import gzip, json, os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IX = os.path.join(ROOT, 'data', 'books', 'ix')
WK = os.path.join(ROOT, 'data', 'books', 'work')
OUT = os.path.join(ROOT, 'data', 'books', 'ixc')


def load(path):
    if not os.path.exists(path):
        return None
    raw = open(path, 'rb').read()
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    return json.loads(raw)


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in glob.glob(os.path.join(OUT, '*.json')) + glob.glob(os.path.join(OUT, '*.json.gz')):
        os.remove(f)
    files = sorted(glob.glob(os.path.join(IX, '*.json*')))
    files = [f for f in files if not f.endswith('manifest.json')]
    total_terms = 0
    for f in files:
        sh = os.path.basename(f).split('.')[0]
        post = load(f) or {}
        wmap = load(os.path.join(WK, sh + '.json'))
        out = {}
        for term, entries in post.items():
            ents = entries if isinstance(entries, list) else list(entries.values())
            works = set()
            for e in ents:
                if not isinstance(e, list) or len(e) < 2:
                    continue
                idx = e[1]
                wid = e[3] if len(e) > 3 else -1
                if isinstance(wid, int) and wid >= 0:
                    works.add(wid)
                elif isinstance(wmap, list) and 0 <= idx < len(wmap) and wmap[idx] is not None:
                    works.add(wmap[idx])
                else:
                    works.add('r:%s:%s' % (sh, idx))
            out[term] = len(works)
        with open(os.path.join(OUT, sh + '.json'), 'w', encoding='utf-8') as fh:
            fh.write(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
        total_terms += len(out)
    print('ix-counts: %d shards, %d terms' % (len(files), total_terms), flush=True)


if __name__ == '__main__':
    main()
