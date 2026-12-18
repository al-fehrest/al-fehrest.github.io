# الكشاف — واجهة السؤال والاستشهاد

واجهة خدمة «الكشاف» في موقع الفهرست. مجلد مستقل: مفيش أي تعديل على صفحات الموقع القائمة.

## الملفات
- `index.html` — الصفحة الوحيدة.
- `assets/config.js` — **العنوان الوحيد اللي بيتغيّر**: `CONFIG.apiUrl`.
- `assets/app.js` — المنطق (السؤال، التدفّق، الفلاتر، المكتبة).
- `assets/api.js` — عميل SSE + مشغّل الملف النموذجي.
- `assets/answer.js` — مولّد الإجابة في الوضع التجريبي.
- `assets/render.js` — تحويل نص الإجابة لـHTML وشرائح استشهاد.
- `assets/export.js` — APA 7 / MLA 9 / Chicago 17 / RIS / CSV.
- `assets/library.js` — مكتبة محلية في المتصفح (localStorage).
- `assets/fixture.js` — الملف النموذجي بنفس شكل عقد الـAPI.
- `assets/fonts/` — خطا الفهرست نفسه (Kufi + Plex Arabic).

## العقد
`POST /api/ask` بجسم `{q, lang, filters}`، والرد SSE أحداث JSON:

```
{type:"sources", items:[{id,title,title_en,abstract,abstract_en,year,degree,university,lang,has_file,file_url,record_url,score}]}
{type:"delta", text:"..."}
{type:"citation", n:1, record_id:"...", quote:"..."}
{type:"done", total_sources:n}
```

`assets/fixture.js` بيولّد نفس الأحداث بالحرف، فتبديل الواجهة على المحرك بيتم بتغيير `apiUrl` في `config.js` بس.

## التشغيل
الصفحة ثابتة بالكامل: افتح `index.html` من أي سيرفر ثابت، أو حط المجلد جوه الموقع كما هو.
للتجربة محليًا: `python3 -m http.server` من جذر المجلد.

## ملاحظات
- مفيش مكتبات خارجية ولا طلبات شبكة غير الـAPI.
- المكتبة محفوظة في متصفح الزاير بس، مفيش حساب ولا سيرفر.
- حقل `author` مش في العقد؛ لو المحرك بعته بيظهر في المراجع المصدّرة، ولو مش موجود التصدير بيشتغل من غير اسم المؤلف.
