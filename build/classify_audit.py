#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""بوابة تدقيق التصنيف قبل النشر.

الاستخدام:
  python3 build/classify_audit.py            # تدقيق التصنيف المنشور + كتابة data/isced/audit.json
  python3 build/classify_audit.py --snapshot # لقطة رجوع قبل أي إعادة بناء
  python3 build/classify_audit.py --rollback # استرجاع آخر لقطة

البوابة تفشل المجال إذا:
  1) عدده صفر (ومجاله كان فيه سجلات قبل كده)، أو
  2) نسبة المطابقة أقل من الحد الأدنى (MIN_RATIO)، أو
  3) العدد اتغير أكثر من MAX_DRIFT عن آخر لقطة منشورة.
"""
import sys, os, json, gzip, glob, random, shutil, argparse
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'build'))
import isced as I

MIN_RATIO = 0.40     # أقل من كده: أغلب سجلات المجال مالهاش أي أثر لغوي من مفرداته
MAX_DRIFT = 0.30     # تغيّر أكبر من 30% عن آخر نشر = فشل يحتاج تفسير
SAMPLE = 100
IDIR = os.path.join(ROOT, 'data', 'isced')
SDIR = os.path.join(IDIR, 'snapshot')

def rd(p):
    if p.endswith('.gz'):
        return json.load(gzip.open(p, 'rt', encoding='utf-8'))
    if os.path.exists(p + '.gz'):
        return json.load(gzip.open(p + '.gz', 'rt', encoding='utf-8'))
    if os.path.exists(p):
        return json.load(open(p, encoding='utf-8'))
    return None

def domain_keywords(code):
    """كل مفردات المجال: قواعده الفرعية + اسمه."""
    out = []
    for c, kws in I.RULES:
        if c.startswith(code):
            out.extend(kws)
    for src in (I.DETAIL, I.NARROW, I.BROAD):
        if code in src:
            out.append(src[code])
    return [I.norm(k) for k in out if k]

def has_trace(text, kws):
    t = I.norm(text)
    if not t:
        return False
    return any(I.kw_boundary_hit(t, k) for k in kws)

def snapshot():
    os.makedirs(SDIR, exist_ok=True)
    for f in glob.glob(os.path.join(IDIR, '*.json')) + glob.glob(os.path.join(IDIR, '*.json.gz')):
        shutil.copy2(f, SDIR)
    if os.path.exists(os.path.join(ROOT, 'data', 'isced.json')):
        shutil.copy2(os.path.join(ROOT, 'data', 'isced.json'), SDIR)
    print('snapshot ->', SDIR, len(os.listdir(SDIR)), 'files')

def rollback():
    if not os.path.isdir(SDIR):
        print('no snapshot'); return 1
    n = 0
    for f in glob.glob(os.path.join(SDIR, '*.json')) + glob.glob(os.path.join(SDIR, '*.json.gz')):
        dst = os.path.join(ROOT, 'data', 'isced.json' if os.path.basename(f) == 'isced.json' else os.path.join('isced', os.path.basename(f)))
        shutil.copy2(f, dst); n += 1
    print('rolled back', n, 'files')
    return 0

def audit():
    codes = [c for c in list(I.BROAD) + list(I.NARROW) + list(I.DETAIL)]
    prev = {}
    pf = os.path.join(SDIR, 'isced.json')
    if os.path.exists(pf):
        try:
            prev = json.load(open(pf, encoding='utf-8')).get('list_files', {})
        except Exception:
            prev = {}
    rows, failed = [], []
    random.seed(11)
    for code in codes:
        p = os.path.join(IDIR, code + '.json')
        if not os.path.exists(p) and os.path.exists(p + '.gz'):
            p = p + '.gz'
        if not os.path.exists(p):
            continue
        data = rd(p)
        n = len(data)
        kws = domain_keywords(code)
        samp = random.sample(data, min(SAMPLE, n)) if n else []
        ok = sum(1 for r in samp if has_trace(r[2] or '', kws) or has_trace(r[3] or '', kws))
        ratio = (ok / len(samp)) if samp else 0.0
        status = 'نجح'
        why = []
        if n == 0:
            status = 'فشل'; why.append('العدد صفر')
        elif ratio < MIN_RATIO:
            status = 'فشل'; why.append(f'نسبة المطابقة {ratio:.0%} < {MIN_RATIO:.0%}')
        pc = prev.get(code)
        if pc and pc > 20 and abs(n - pc) / pc > MAX_DRIFT:
            status = 'فشل'; why.append(f'تغيّر {abs(n-pc)/pc:.0%} عن آخر نشر ({pc})')
        rows.append({'code': code, 'name': I.DETAIL.get(code) or I.NARROW.get(code) or I.BROAD.get(code, '?'),
                     'count': n, 'ratio': round(ratio, 3), 'status': status, 'why': '؛ '.join(why),
                     'samples': [[(r[2] or '')[:90], r[0]] for r in samp[:3]]})
        if status == 'فشل':
            failed.append(rows[-1])
    rows.sort(key=lambda r: -r['count'])
    out = {'min_ratio': MIN_RATIO, 'max_drift': MAX_DRIFT, 'sample': SAMPLE,
           'checked': len(rows), 'failed': len(failed), 'domains': rows}
    json.dump(out, open(os.path.join(IDIR, 'audit.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    w = max((len(r['name']) for r in rows), default=10)
    print(f"{'كود':<5}{'المجال':<{w+2}}{'العدد':>8}{'مطابقة':>9}  الحالة")
    for r in rows:
        print(f"{r['code']:<5}{r['name']:<{w+2}}{r['count']:>8}{r['ratio']*100:>8.0f}%  {r['status']} {r['why']}")
    print(f"\nفحص {len(rows)} مجال · فشل {len(failed)} · audit.json مكتوب")
    return 1 if failed else 0

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--snapshot', action='store_true')
    ap.add_argument('--rollback', action='store_true')
    a = ap.parse_args()
    if a.snapshot:
        snapshot(); sys.exit(0)
    if a.rollback:
        sys.exit(rollback())
    sys.exit(audit())
