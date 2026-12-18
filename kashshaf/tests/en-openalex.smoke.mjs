/**
 * Smoke run for kashshaf/en-openalex.mjs on real Arabic questions.
 *
 *   node kashshaf/tests/en-openalex.smoke.mjs            # 5 questions, full
 *   node kashshaf/tests/en-openalex.smoke.mjs --no-translate
 *
 * Prints a JSON report to stdout and writes the full records to
 * /tmp/kashshaf-en-openalex-report.json for inspection.
 */
import { writeFileSync } from 'node:fs';
import { searchEnglishWithMeta, mergeRanked, searchEnglish } from '../en-openalex.mjs';

const QUERIES = [
  'أثر الذكاء الاصطناعي على جودة التعليم العالي',
  'العنف الأسري وأثره على التحصيل الدراسي للأطفال',
  'التنمر الإلكتروني بين طلاب الجامعات',
  'حوكمة الشركات وأثرها على الأداء المالي',
  'تغير المناخ وأثره على الأمن الغذائي في الوطن العربي',
];

const noTranslate = process.argv.includes('--no-translate');
const LIMIT = Number(process.env.KASHSHAF_LIMIT || 8);

const report = { started_at: new Date().toISOString(), limit: LIMIT, translate: !noTranslate, queries: [] };

for (const q of QUERIES) {
  const t0 = Date.now();
  let result;
  try {
    result = await searchEnglishWithMeta(q, {
      limit: LIMIT,
      translate: !noTranslate,
      translateChars: 600,
      concurrency: 2,
      filters: { lang: 'en' },
    });
  } catch (err) {
    report.queries.push({ query_ar: q, error: String(err?.message || err) });
    continue;
  }
  const ms = Date.now() - t0;
  const { records, meta } = result;
  const withFullText = records.filter((r) => r.full_text_url).length;
  const oa = records.filter((r) => r.is_oa).length;
  const translated = records.filter((r) => r.translated).length;
  report.queries.push({
    query_ar: q,
    focus_en: meta.expansion?.focus_en,
    keywords_en: meta.expansion?.keywords_en,
    expansion_via: meta.expansion?.via,
    openalex_requests: meta.requests,
    budget: meta.budget,
    errors: meta.errors,
    ms,
    returned: records.length,
    with_full_text: withFullText,
    open_access: oa,
    translated_to_ar: translated,
    sample: records.slice(0, 3).map((r) => ({
      id: r.id,
      title_en: (r.title_en || '').slice(0, 110),
      title_ar: (r.title_ar || '').slice(0, 110),
      year: r.year,
      is_oa: r.is_oa,
      has_full_text: Boolean(r.full_text_url),
      score: r.score,
      score_parts: r.score_parts,
      abstract_ar_chars: (r.abstract_ar || '').length,
    })),
  });
  process.stderr.write(`done: ${q} -> ${records.length} records in ${ms}ms\n`);
}

// contract + merge sanity checks (no network)
const probe = await searchEnglish('الذكاء الاصطناعي في التعليم', { limit: 2, translate: false });
const shape = ['id', 'title_en', 'title_ar', 'abstract_en', 'abstract_ar', 'year', 'doi', 'url', 'is_oa', 'full_text_url', 'source'];
report.contract = {
  keys_ok: probe.every((r) => shape.every((k) => k in r)),
  source_ok: probe.every((r) => r.source === 'openalex'),
  count: probe.length,
};

const fakeAr = [
  { id: 'ar:1', title: 'سجل عربي أول', source: 'alfihrist', score: 0.91 },
  { id: 'ar:2', title: 'سجل عربي ثاني', source: 'alfihrist', score: 0.44 },
];
const merged = mergeRanked(fakeAr, probe.map((r) => ({ ...r, score: r.score ?? 0.5 })), { limit: 6 });
report.merge = merged.map((r) => ({ id: r.id, source: r.source, merged_score: Number(r.merged_score.toFixed(3)), rank: r.rank }));

const totals = report.queries.reduce((acc, q) => {
  acc.returned += q.returned || 0;
  acc.with_full_text += q.with_full_text || 0;
  acc.open_access += q.open_access || 0;
  acc.translated_to_ar += q.translated_to_ar || 0;
  return acc;
}, { returned: 0, with_full_text: 0, open_access: 0, translated_to_ar: 0 });
report.totals = totals;
report.finished_at = new Date().toISOString();

writeFileSync('/tmp/kashshaf-en-openalex-report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
