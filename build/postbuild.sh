#!/usr/bin/env bash
# بعد كل build: اضغط ملفات البيانات اللي المتصفح بيحمّلها (المتصفح بيفكها بـ DecompressionStream).
set -e
cd "$(dirname "$0")/.."
find data/art/meta data/art/ix data/art/abs data/art/f data/abs data/rec data/sim \
     data/picks.json data/isced data/books/work data/books/meta data/books/ix data/patents/meta data/patents/ix search/idx search/docs \
     -type f -name '*.json' ! -name 'manifest.json' -print0 2>/dev/null \
  | xargs -0 -r -P 4 -n 50 gzip -6 -f
[ -f data/books/idmap.json ] && gzip -6 -f data/books/idmap.json
[ -f data/patents/idmap.json ] && gzip -6 -f data/patents/idmap.json
python3 build/stamp-assets.py
python3 build/stamp-mag-jsonld.py
python3 build/stamp-beacon.py
node build/sitemap.mjs
echo "postbuild: data compressed"
