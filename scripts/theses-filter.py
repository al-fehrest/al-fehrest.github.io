#!/usr/bin/env python3
"""فلتر نشر الرسائل: master -> data/theses.json.gz، بثّ سجل سجل (ذاكرة منخفضة).

القاعدة: يُحفظ السجل لو عنده رابط ملف (download) أو ملخص (abstract).
الاستخدام: python3 scripts/theses-filter.py [master] [out]
"""
import sys, gzip, json, re, os

def main(src='data/master/theses.json.gz', dst='data/theses.json.gz'):
    dec=json.JSONDecoder()
    recs_tmp=dst+'.recs'
    kept=0; dropped=0
    with gzip.open(src,'rt',encoding='utf-8') as f, open(recs_tmp,'w',encoding='utf-8') as r:
        buf=''
        while '"records"' not in buf or '[' not in buf:
            c=f.read(1<<20)
            if not c: raise SystemExit('head not found')
            buf+=c
        i=buf.index('[', buf.index('"records"'))
        head=buf[:i+1]
        buf=buf[i+1:]
        while True:
            buf=buf.lstrip(', \n\r\t')
            if not buf or buf[0]==']':
                c=f.read(1<<22)
                if not c: break
                buf+=c; continue
            if buf[0]!='{':
                c=f.read(1<<22)
                if not c: break
                buf+=c; continue
            try:
                obj,end=dec.raw_decode(buf)
            except ValueError:
                c=f.read(1<<22)
                if not c: raise SystemExit('truncated element')
                buf+=c; continue
            buf=buf[end:]
            if (obj.get('download') or '').strip() or (obj.get('abstract') or '').strip():
                r.write(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n')
                kept+=1
            else:
                dropped+=1
    head=re.sub(r'"count":\d+', '"count":%d'%kept, head, count=1)
    tmp=dst+'.tmp'
    with gzip.open(tmp,'wt',encoding='utf-8',compresslevel=9) as w, open(recs_tmp,'r',encoding='utf-8') as r:
        w.write(head)
        first=True
        for line in r:
            line=line.rstrip('\n')
            if not line: continue
            w.write(('' if first else ',')+line)
            first=False
        w.write(']}')
    os.replace(tmp,dst)
    os.remove(recs_tmp)
    print(json.dumps({'kept':kept,'dropped':dropped}))

if __name__=='__main__':
    main(*sys.argv[1:])
