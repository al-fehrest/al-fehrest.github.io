/**
 * kashshaf/en-openalex.mjs
 * ---------------------------------------------------------------------------
 * الكشاف — الطبقة الإنجليزية (English layer)
 *
 * One entry point:
 *
 *   import { searchEnglish } from './kashshaf/en-openalex.mjs';
 *   const records = await searchEnglish('أثر الذكاء الاصطناعي على جودة التعليم العالي', { limit: 10 });
 *
 * Every record:
 *   { id, title_en, title_ar, abstract_en, abstract_ar, year, doi, url,
 *     is_oa, full_text_url, source: 'openalex', ...extras }
 *
 * Design notes
 * ------------
 * 1. No API key required. Every request carries `mailto` for the polite pool.
 *    OpenAlex meters anonymous use: ~$0.001 per search against a $0.10 daily
 *    budget shared by the whole IP, i.e. roughly 100 searches/day with no key.
 *    With the project's free key (OPENALEX_API_KEY env, opts.apiKey, or the
 *    vault entry) the budget is $1/day, i.e. ~1,000 searches/day. This module
 *    therefore issues exactly one request per search in the normal case, a
 *    second only when the first came back thin, and never retries a 429.
 * 2. Translation is pluggable, in this order of preference:
 *      a. Workers AI binding (`opts.ai`, Cloudflare) — best Arabic quality;
 *      b. a LibreTranslate-compatible endpoint (`opts.translateUrl`);
 *      c. MyMemory (no key, chunked) — the default fallback;
 *      d. nothing: records come back English-only with *_ar = null.
 *    Translation never throws and never blocks the English records: a failed
 *    translation degrades to `title_ar/abstract_ar = null` and `translated:false`.
 * 3. Ranking is one function, shared with the Arabic index results, so the two
 *    sources interleave in a single order (see RANK_WEIGHTS / mergeRanked).
 *    Weights agreed with the service owner: 0.60 semantic + 0.22 recency +
 *    0.18 full text; an exact tie goes to the Arabic index record.
 * 4. The same question asked again within 24h is served from the query cache
 *    (memory, or `opts.cache` KV binding) so the metered budget survives.
 * ---------------------------------------------------------------------------
 */

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

export const OPENALEX_WORKS = 'https://api.openalex.org/works';
export const CONTACT_MAILTO = 'osamafawzy457@gmail.com';

/** Ranking: semantic match + recency + full-text availability. Sums to 1. */
export const RANK_WEIGHTS = { semantic: 0.6, recency: 0.22, fulltext: 0.18 };

/** Recency half-life in years for the recency component. */
export const RECENCY_WINDOW_YEARS = 25;

export const DEFAULTS = {
  limit: 10,
  /** candidates pulled from OpenAlex before ranking (1 request) */
  poolSize: 40,
  /** chars of English abstract kept per record */
  abstractChars: 1400,
  /** chars of English abstract sent to the translator per record */
  translateChars: 900,
  requestTimeoutMs: 9000,
  translateTimeoutMs: 12000,
  /** minimum candidates before a second, looser query is attempted */
  minCandidates: 8,
  translateModel: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  translateProvider: 'auto',
};

/**
 * Answer cache. OpenAlex meters anonymous traffic (about $0.10/day = ~100
 * requests shared per IP), so the same question asked again within a day must
 * not spend budget. The ranked pool is cached, not the sliced answer, so a
 * later request with a bigger `limit` still gets served.
 * `opts.cache` may be a KV-style binding ({get, put}) for a 24h cache that
 * survives the isolate; otherwise it lives in memory.
 */
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 300;
const queryCache = new Map();

export function queryCacheKey(queryAr, filters = {}) {
  const norm = String(queryAr || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const stableFilters = JSON.stringify(filters, Object.keys(filters).sort());
  return `kashshaf:en:${norm}::${stableFilters}`;
}

async function cacheRead(key, opts) {
  const ttlMs = opts.cacheTtlMs ?? CACHE_TTL_MS;
  const external = opts.cache;
  if (external && typeof external.get === 'function') {
    try {
      const raw = await external.get(key);
      if (raw) {
        const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (value && value.stored_at && Date.now() - value.stored_at <= ttlMs) return value;
      }
    } catch {
      /* fall back to the in-memory cache */
    }
  }
  const entry = queryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.stored_at > ttlMs) { queryCache.delete(key); return null; }
  return entry;
}

async function cacheWrite(key, value, opts) {
  const ttlMs = opts.cacheTtlMs ?? CACHE_TTL_MS;
  queryCache.set(key, value);
  if (queryCache.size > CACHE_MAX_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of queryCache) if (now - v.stored_at > ttlMs) queryCache.delete(k);
    while (queryCache.size > CACHE_MAX_ENTRIES) queryCache.delete(queryCache.keys().next().value);
  }
  const external = opts.cache;
  if (external && typeof external.put === 'function') {
    try {
      await external.put(key, JSON.stringify(value), { expirationTtl: Math.max(60, Math.floor(ttlMs / 1000)) });
    } catch {
      /* best effort: the in-memory cache still holds it */
    }
  }
}

const OPENALEX_SELECT = [
  'id', 'doi', 'title', 'publication_year', 'language', 'type',
  'open_access', 'best_oa_location', 'primary_location', 'abstract_inverted_index',
  'cited_by_count', 'authorships',
].join(',');

/* -------------------------------------------------------------------------- */
/* Small text utilities                                                       */
/* -------------------------------------------------------------------------- */

const AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

/** Normalise Arabic for matching: diacritics, tatweel, alef/ya/ta-marbuta forms. */
export function normalizeArabic(input) {
  if (!input) return '';
  return String(input)
    .replace(AR_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
}

const EN_STOP = new Set(('a an the of in on for and or to with without from by at as is are was were be been being ' +
  'this that these those its their his her our your my it we they he she i you not no do does did ' +
  'study studies paper article research effect effects impact role using use used based between among ' +
  'into about over under more most less least such can could may might should would will shall ' +
  'how what why when where which who whom whose than then there here also both each other some any ' +
  'case cases new novel approach approaches analysis analyses results findings aim aims objective objectives ' +
  'purpose method methods methodology data evidence review systematic').split(/\s+/));

const AR_STOP = new Set(('في من على عن الى إلى مع بين حول اثر أثر تأثير دور خلال بعد قبل حيث كما او أو ثم ' +
  'هذا هذه ذلك تلك التي الذي الذين ما لا لم لن هل كيف ماذا متى اين أين دراسة بحث مقاله مقالة ' +
  'اليه إليه عليها عليه منها منه بها به لها له كان كانت يكون تكون قد كل بعض غير اي أي').split(/\s+/));

/** Content tokens of an English string (lowercased, stopwords dropped, light stem). */
export function tokensEn(text) {
  if (!text) return [];
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !EN_STOP.has(w))
    .map(stemEn);
}

function stemEn(w) {
  if (w.length > 5 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** Content tokens of an Arabic string. */
export function tokensAr(text) {
  if (!text) return [];
  return normalizeArabic(text)
    .split(/\s+/)
    .filter((w) => w.length > 2 && !AR_STOP.has(w));
}

/** Rebuild a plain abstract from OpenAlex's abstract_inverted_index. */
export function reconstructAbstract(invertedIndex) {
  if (!invertedIndex) return '';
  const slots = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    for (const p of positions) slots[p] = word;
  }
  return slots.filter(Boolean).join(' ').replace(/\s+([.,;:])/g, '$1').trim();
}

function shortOpenAlexId(fullId) {
  const m = /(W\d+)$/.exec(String(fullId || ''));
  return m ? m[1] : String(fullId || '');
}

function doiOf(work) {
  const raw = work?.doi || work?.ids?.doi || null;
  if (!raw) return null;
  return String(raw).replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').toLowerCase();
}

function fullTextUrlOf(work) {
  const bol = work?.best_oa_location || {};
  const oa = work?.open_access || {};
  const pri = work?.primary_location || {};
  return bol.pdf_url || bol.landing_page_url || oa.oa_url || pri.pdf_url || pri.landing_page_url || null;
}

/* -------------------------------------------------------------------------- */
/* Translation                                                                */
/* -------------------------------------------------------------------------- */

const translationCache = new Map();
const TRANSLATION_CACHE_MAX = 1200;

function cacheKey(text, from, to) {
  return `${from}>${to}:${text}`;
}

function cacheGet(k) {
  return translationCache.has(k) ? translationCache.get(k) : undefined;
}

function cacheSet(k, v) {
  if (translationCache.size >= TRANSLATION_CACHE_MAX) {
    const first = translationCache.keys().next().value;
    translationCache.delete(first);
  }
  translationCache.set(k, v);
}

const AR_PROMPT = [
  'أنت مترجم أكاديمي محترف يعمل في فهرس بحثي عربي.',
  'ترجم النص الإنجليزي إلى عربية فصحى سليمة ومقروءة، بأسلوب بحثي طبيعي لا ترجمة حرفية.',
  'حافظ على المعنى كاملًا: لا تُضف معلومة ولا تحذف معلومة ولا تختصر.',
  'المصطلحات العلمية المتخصصة: اذكر المصطلح العربي ثم المصطلح الإنجليزي بين قوسين في أول ظهور فقط.',
  'اترك أسماء الأعلام والاختصارات كما هي إن لم يكن لها مقابل عربي شائع.',
  'أعد الترجمة وحدها بلا مقدمات ولا شرح ولا علامات اقتباس.',
].join('\n');

const EN_PROMPT = [
  'You translate Arabic academic search queries into a short, precise English search phrase.',
  'Keep the meaning and the domain terms; do not add topics.',
  'Return only the English translation, no quotes, no explanation.',
].join('\n');

/**
 * Pick a translator. Returns `async (texts: string[], from, to, kind) => string[]|null`.
 * kind: 'query' | 'title' | 'abstract'
 */
function makeTranslator(opts) {
  const provider = opts.translateProvider || opts.provider || DEFAULTS.translateProvider;
  const ai = opts.ai || null;
  const translateUrl = opts.translateUrl || null;
  const model = opts.model || opts.translateModel || DEFAULTS.translateModel;
  const timeoutMs = opts.translateTimeoutMs || DEFAULTS.translateTimeoutMs;
  const fetchImpl = opts.fetch || globalThis.fetch;

  if (provider === 'none') return null;

  if (ai && provider !== 'mymemory' && provider !== 'libretranslate') {
    return async (texts, from, to, kind) => {
      const out = [];
      for (const text of texts) {
        const key = cacheKey(text, from, to);
        const hit = cacheGet(key);
        if (hit !== undefined) { out.push(hit); continue; }
        try {
          const system = to === 'ar' ? AR_PROMPT : EN_PROMPT;
          const res = await withTimeout(
            ai.run(model, {
              messages: [
                { role: 'system', content: system },
                { role: 'user', content: kind === 'abstract' ? `النص:\n${text}` : text },
              ],
              max_tokens: kind === 'abstract' ? 900 : 120,
              temperature: 0.1,
            }),
            timeoutMs,
          );
          const value = extractAiText(res);
          if (value) cacheSet(key, value);
          out.push(value || null);
        } catch {
          out.push(null);
        }
      }
      return out;
    };
  }

  if (translateUrl) {
    return async (texts, from, to) => {
      const out = [];
      for (const text of texts) {
        const key = cacheKey(text, from, to);
        const hit = cacheGet(key);
        if (hit !== undefined) { out.push(hit); continue; }
        try {
          const res = await withTimeout(fetchImpl(translateUrl, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ q: text, source: from, target: to, format: 'text' }),
          }), timeoutMs);
          const data = await res.json();
          const value = data?.translatedText || null;
          if (value) cacheSet(key, value);
          out.push(value);
        } catch {
          out.push(null);
        }
      }
      return out;
    };
  }

  // MyMemory: no key, ~500 chars per request, so chunk long abstracts.
  return async (texts, from, to) => {
    const out = [];
    for (const text of texts) {
      const key = cacheKey(text, from, to);
      const hit = cacheGet(key);
      if (hit !== undefined) { out.push(hit); continue; }
      try {
        const chunks = chunkForMyMemory(text);
        const parts = [];
        let dead = false;
        for (const chunk of chunks) {
          if (dead) break;
          const url = 'https://api.mymemory.translated.net/get?q=' +
            encodeURIComponent(chunk) +
            `&langpair=${from}|${to}` +
            (CONTACT_MAILTO ? `&de=${encodeURIComponent(CONTACT_MAILTO)}` : '');
          const res = await withTimeout(fetchImpl(url), timeoutMs);
          const data = await res.json();
          if (data?.quotaFinished || data?.responseStatus !== 200 || !data?.responseData?.translatedText) {
            dead = true;
            break;
          }
          parts.push(String(data.responseData.translatedText));
        }
        const value = parts.length ? parts.join(' ').replace(/\s+/g, ' ').trim() : null;
        if (value) cacheSet(key, value);
        out.push(value);
      } catch {
        out.push(null);
      }
    }
    return out;
  };
}

function extractAiText(res) {
  if (!res) return null;
  const raw = typeof res === 'string'
    ? res
    : res.response ?? res.result?.response ?? res.text ?? res.output_text ?? '';
  const value = String(raw).trim().replace(/^["'«»]+|["'«»]+$/g, '').trim();
  return value || null;
}

/** Split text into <=450-char chunks on sentence boundaries (MyMemory's per-request limit). */
function chunkForMyMemory(text, max = 450) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return [clean];
  const sentences = clean.match(/[^.!?؛؟]+[.!?؛؟]?/g) || [clean];
  const chunks = [];
  let buf = '';
  for (const s of sentences) {
    if ((buf + ' ' + s).trim().length <= max) {
      buf = (buf ? buf + ' ' : '') + s.trim();
    } else {
      if (buf) chunks.push(buf);
      if (s.length <= max) { buf = s.trim(); continue; }
      // hard-wrap a single oversized sentence
      let rest = s.trim();
      while (rest.length > max) {
        const cut = rest.lastIndexOf(' ', max);
        const at = cut > 60 ? cut : max;
        chunks.push(rest.slice(0, at).trim());
        rest = rest.slice(at).trim();
      }
      buf = rest;
    }
  }
  if (buf) chunks.push(buf);
  return chunks.filter(Boolean);
}

function withTimeout(promise, ms) {
  if (!ms || ms <= 0) return promise;
  let timer;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timer)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms); }),
  ]);
}

/* -------------------------------------------------------------------------- */
/* Arabic → English query expansion                                           */
/* -------------------------------------------------------------------------- */

/**
 * Fallback glossary, used only when no translator is available, so the module
 * still returns something useful offline instead of an empty list.
 */
export const AR_EN_GLOSSARY = {
  'الذكاء': 'artificial intelligence', 'الاصطناعي': 'artificial intelligence',
  'التعليم': 'education', 'العالي': 'higher', 'الجامعات': 'universities',
  'الطلاب': 'students', 'الطالب': 'student', 'المعلم': 'teacher', 'المعلمين': 'teachers',
  'المدرسة': 'school', 'المدارس': 'schools', 'الادارة': 'management', 'الإدارة': 'management',
  'التنمر': 'bullying', 'الالكتروني': 'electronic', 'الإلكتروني': 'electronic',
  'الاسرة': 'family', 'الأسرة': 'family', 'العنف': 'violence', 'الاطفال': 'children',
  'التحصيل': 'achievement', 'الدراسي': 'academic', 'الدراسة': 'study',
  'حوكمة': 'governance', 'الشركات': 'corporations', 'الاداء': 'performance', 'المالي': 'financial',
  'المناخ': 'climate', 'تغير': 'change', 'البيئة': 'environment', 'الاستدامة': 'sustainability',
  'الامن': 'security', 'الغذائي': 'food', 'الوطن': 'homeland', 'العربي': 'Arab',
  'الاعلام': 'media', 'الإعلام': 'media', 'الرقمي': 'digital', 'الخطاب': 'discourse',
  'النقدي': 'critical', 'تحليل': 'analysis', 'المراة': 'women', 'المرأة': 'women',
  'الحقوق': 'law', 'القانون': 'law', 'الاقتصاد': 'economics', 'الاقتصادي': 'economic',
  'الصحة': 'health', 'الطب': 'medicine', 'الادب': 'literature', 'الأدب': 'literature',
  'اللغة': 'language', 'العربية': 'Arabic', 'التاريخ': 'history', 'الفلسفة': 'philosophy',
  'علم': 'science', 'النفس': 'psychology', 'الاجتماع': 'sociology', 'السياسة': 'politics',
};

/**
 * Turn an Arabic question into an English search focus + keywords.
 * @returns {Promise<{focus_en:string, keywords_en:string[], keywords_ar:string[], via:string, translation_failed:boolean}>}
 */
export async function expandQuery(queryAr, opts = {}) {
  const translate = opts.translator !== undefined ? opts.translator : makeTranslator(opts);
  const query = String(queryAr || '').trim();
  const keywords_ar = tokensAr(query);

  if (!query) {
    return { focus_en: '', keywords_en: [], keywords_ar, via: 'empty', translation_failed: false };
  }

  let focus_en = null;
  if (translate) {
    const [translated] = await translate([query], 'ar', 'en', 'query');
    if (translated && /[a-z]/i.test(translated)) focus_en = translated.replace(/\s+/g, ' ').trim();
  }

  let via = focus_en ? 'mt' : 'glossary';
  if (!focus_en) {
    const hits = [];
    for (const word of String(query).split(/\s+/)) {
      const key = word.replace(/[^\p{L}]/gu, '');
      const hit = AR_EN_GLOSSARY[key];
      if (hit && !hits.includes(hit)) hits.push(hit);
    }
    focus_en = hits.join(' ');
  }

  const keywords_en = uniq(tokensEn(focus_en)).slice(0, 6);
  return {
    focus_en: focus_en || '',
    keywords_en,
    keywords_ar,
    via,
    translation_failed: via === 'glossary',
  };
}

function uniq(arr) {
  return [...new Set(arr)];
}

/** OPENALEX_API_KEY from the environment (Node scripts, local tools). Workers pass opts.apiKey. */
function envApiKey() {
  try {
    if (typeof process !== 'undefined' && process.env && process.env.OPENALEX_API_KEY) {
      return process.env.OPENALEX_API_KEY;
    }
  } catch {
    /* no process in this runtime */
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* OpenAlex request                                                           */
/* -------------------------------------------------------------------------- */

/** Build the OpenAlex filter string from our filter object. */
export function buildFilter(filters = {}) {
  const parts = [];
  if (filters.year_from) parts.push(`from_publication_date:${filters.year_from}-01-01`);
  if (filters.year_to) parts.push(`to_publication_date:${filters.year_to}-12-31`);
  if (filters.oa_only) parts.push('is_oa:true');
  if (filters.lang !== null && filters.lang !== undefined && filters.lang !== '' && filters.lang !== 'any') {
    parts.push(`language:${filters.lang}`);
  }
  if (Array.isArray(filters.types) && filters.types.length) parts.push(`type:${filters.types.join('|')}`);
  if (filters.extra) parts.push(String(filters.extra));
  return parts.join(',');
}

function buildUrl({ search, filter, perPage, page = 1, apiKey }) {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (filter) params.set('filter', filter);
  params.set('per-page', String(Math.min(200, Math.max(1, perPage))));
  if (page > 1) params.set('page', String(page));
  params.set('select', OPENALEX_SELECT);
  if (CONTACT_MAILTO) params.set('mailto', CONTACT_MAILTO);
  if (apiKey) params.set('api_key', apiKey);
  return `${OPENALEX_WORKS}?${params.toString()}`;
}

async function fetchWorks(url, { fetchImpl, timeoutMs, signal }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (signal) signal.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetchImpl(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    const budget = {
      remaining_usd: Number(res.headers.get('x-ratelimit-remaining-usd') ?? NaN),
      remaining: Number(res.headers.get('x-ratelimit-remaining') ?? NaN),
      cost_usd: Number(res.headers.get('x-ratelimit-cost-usd') ?? NaN),
    };
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ok: false, status: res.status, budget, error: `openalex_${res.status}`, body: body.slice(0, 300) };
    }
    const data = await res.json();
    return { ok: true, status: res.status, budget, data };
  } catch (err) {
    return { ok: false, status: 0, budget: {}, error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

/* -------------------------------------------------------------------------- */
/* Mapping + ranking                                                          */
/* -------------------------------------------------------------------------- */

/** Map one OpenAlex work to our record shape (English only, no translation yet). */
export function mapWork(work) {
  if (!work) return null;
  const abstract_en = reconstructAbstract(work.abstract_inverted_index);
  const oa = work.open_access || {};
  const doi = doiOf(work);
  const full_text_url = fullTextUrlOf(work);
  const authors = (work.authorships || [])
    .map((a) => a?.author?.display_name)
    .filter(Boolean)
    .slice(0, 8);
  return {
    id: `oa:${shortOpenAlexId(work.id)}`,
    title_en: work.title || work.display_name || '',
    title_ar: null,
    abstract_en,
    abstract_ar: null,
    year: work.publication_year || null,
    doi,
    url: doi ? `https://doi.org/${doi}` : (work.id || null),
    is_oa: Boolean(oa.is_oa),
    full_text_url,
    source: 'openalex',
    // extras (safe to ignore)
    openalex_id: work.id || null,
    type: work.type || null,
    language: work.language || null,
    cited_by_count: work.cited_by_count || 0,
    authors,
    venue: work.primary_location?.source?.display_name || null,
    oa_status: oa.oa_status || null,
    translated: false,
  };
}

/**
 * Semantic component: lexical coverage of the query terms in title/abstract,
 * or an embedding cosine when `ctx.embedQuery` / `ctx.embedDocs` are supplied.
 */
export function semanticScore(record, ctx) {
  const terms = ctx.terms || [];
  if (!terms.length) return 0;
  const titleTokens = new Set([...tokensEn(record.title_en), ...tokensAr(record.title_ar)]);
  const absTokens = new Set([...tokensEn(record.abstract_en), ...tokensAr(record.abstract_ar)]);
  let earned = 0;
  let possible = 0;
  for (const term of terms) {
    possible += 2;
    if (titleTokens.has(term)) earned += 2;
    else if (absTokens.has(term)) earned += 1;
  }
  let score = possible ? earned / possible : 0;
  const focus = (ctx.focusPhrase || '').toLowerCase().trim();
  if (focus && record.title_en && record.title_en.toLowerCase().includes(focus)) score += 0.15;
  return Math.max(0, Math.min(1, score));
}

export function recencyScore(record, ctx = {}) {
  const year = Number(record.year);
  if (!year) return 0.35;
  const now = ctx.currentYear || new Date().getFullYear();
  const age = Math.max(0, now - year);
  const base = Math.max(0, 1 - age / RECENCY_WINDOW_YEARS);
  // a gentle nudge for work from the last five years
  return Math.min(1, base + (age <= 5 ? 0.15 : 0));
}

export function fullTextScore(record) {
  if (record.full_text_url) return 1;
  if (record.is_oa) return 0.55;
  return 0.15;
}

/** Full score with its parts, so the UI or logs can explain a rank. */
export function scoreRecord(record, ctx = {}) {
  const semantic = ctx.embeddings?.has?.(record.id)
    ? 0.65 * ctx.embeddings.get(record.id) + 0.35 * semanticScore(record, ctx)
    : semanticScore(record, ctx);
  const recency = recencyScore(record, ctx);
  const fulltext = fullTextScore(record);
  const score =
    RANK_WEIGHTS.semantic * semantic +
    RANK_WEIGHTS.recency * recency +
    RANK_WEIGHTS.fulltext * fulltext;
  return { score, parts: { semantic, recency, fulltext } };
}

/** Rank English records in place-safe order (returns a new array). */
export function rankRecords(records, ctx = {}) {
  return records
    .map((record) => {
      const { score, parts } = scoreRecord(record, ctx);
      return { ...record, score: Number(score.toFixed(6)), score_parts: round(parts) };
    })
    .sort((a, b) => b.score - a.score || (b.cited_by_count || 0) - (a.cited_by_count || 0));
}

function round(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) out[k] = Number(v.toFixed(4));
  return out;
}

/**
 * Merge Arabic-index results and English results into one order.
 *
 * Both sides are min-max normalised inside their own list (a source with a
 * different scoring scale cannot outrank by scale alone), then sorted by the
 * normalised score. `preferArabicOnTie` only breaks exact ties, so English
 * results are never pushed below Arabic ones just for being English.
 *
 * @param {object[]} arRecords records from our own index (need at least id/title/score)
 * @param {object[]} enRecords records from searchEnglish (already ranked)
 */
export function mergeRanked(arRecords = [], enRecords = [], opts = {}) {
  const limit = opts.limit ?? 0;
  const preferArabicOnTie = opts.preferArabicOnTie !== false;
  const norm = (list) => {
    const scores = list.map((r) => Number(r.score) || 0);
    if (!scores.length) return [];
    const max = Math.max(...scores);
    const min = Math.min(...scores);
    const span = max - min;
    return list.map((r, i) => ({
      ...r,
      source_rank: i + 1,
      merged_score: span > 0 ? (scores[i] - min) / span : 1,
    }));
  };
  const merged = [...norm(arRecords), ...norm(enRecords)];
  merged.sort((a, b) => {
    if (b.merged_score !== a.merged_score) return b.merged_score - a.merged_score;
    if (a.source !== b.source) {
      const arFirst = a.source !== 'openalex';
      return preferArabicOnTie ? (arFirst ? -1 : 1) : (arFirst ? 1 : -1);
    }
    return (a.source_rank || 0) - (b.source_rank || 0);
  });
  const out = merged.map((r, i) => ({ ...r, rank: i + 1 }));
  return limit > 0 ? out.slice(0, limit) : out;
}

/* -------------------------------------------------------------------------- */
/* Localisation (EN → AR)                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Fill title_ar / abstract_ar for records, in place on a copy.
 * Never throws; records whose translation failed keep null and translated:false.
 */
export async function localizeRecords(records, opts = {}) {
  const translate = opts.translator !== undefined ? opts.translator : makeTranslator(opts);
  if (!translate || !records.length) return records;
  const translateChars = opts.translateChars ?? DEFAULTS.translateChars;
  const concurrency = opts.concurrency ?? 4;

  const tasks = records.map((record, index) => ({ index, record }));
  const results = records.slice();

  async function worker() {
    while (tasks.length) {
      const job = tasks.shift();
      if (!job) break;
      const { record } = job;
      if (record.translated && record.title_ar) continue;
      try {
        const texts = [];
        const kinds = [];
        if (record.title_en) { texts.push(record.title_en); kinds.push('title'); }
        const abstractSlice = (record.abstract_en || '').slice(0, translateChars);
        if (abstractSlice) { texts.push(abstractSlice); kinds.push('abstract'); }
        if (!texts.length) continue;
        const translated = await translate(texts, 'en', 'ar', kinds[0]);
        const title_ar = kinds[0] === 'title' ? translated[0] : null;
        const abstract_ar = kinds[0] === 'title' ? (translated[1] || null) : (translated[0] || null);
        const ok = Boolean(title_ar || abstract_ar);
        results[job.index] = {
          ...record,
          title_ar: title_ar || record.title_ar || null,
          abstract_ar: abstract_ar || record.abstract_ar || null,
          translated: ok,
        };
      } catch {
        /* keep English only */
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, records.length) }, worker));
  return results;
}

/* -------------------------------------------------------------------------- */
/* Public entry point                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Search OpenAlex from an Arabic question and return records ready for the
 * الكشاف answer engine (English metadata + Arabic rendering).
 *
 * @param {string} queryAr
 * @param {object} [options]
 * @param {number} [options.limit=10]           results returned
 * @param {object} [options.filters]            { year_from, year_to, oa_only, lang, types, extra }
 * @param {boolean}[options.translate=true]     set false for a fast English-only pass
 * @param {object} [options.ai]                 Workers AI binding (env.AI)
 * @param {Function}[options.fetch]             fetch override
 * @param {string} [options.apiKey]             optional OpenAlex key (raises the daily budget)
 * @returns {Promise<object[]>}
 */
export async function searchEnglish(queryAr, options = {}) {
  const { records } = await searchEnglishWithMeta(queryAr, options);
  return records;
}

/** Same as searchEnglish, plus the query expansion, budget and error details. */
export async function searchEnglishWithMeta(queryAr, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const filters = { lang: 'en', ...(options.filters || {}) };
  const fetchImpl = opts.fetch || globalThis.fetch;
  const meta = { expansion: null, requests: 0, budget: null, errors: [], query_ar: queryAr, cached: false };

  if (!fetchImpl) throw new Error('searchEnglish: no fetch available');
  if (!String(queryAr || '').trim()) {
    return { records: [], meta: { ...meta, errors: ['empty_query'] } };
  }

  // Cache first: a repeat of the same question inside 24h costs no OpenAlex budget.
  const cacheKey = queryCacheKey(queryAr, filters);
  const hit = await cacheRead(cacheKey, opts);
  if (hit && Array.isArray(hit.records) && hit.records.length) {
    const records = hit.records.map((r) => ({ ...r }));
    meta.expansion = hit.expansion || null;
    meta.cached = true;
    meta.cache_age_ms = hit.stored_at ? Date.now() - hit.stored_at : null;
    if (opts.translate !== false) {
      const head = records.slice(0, opts.limit || DEFAULTS.limit);
      const missing = head.filter((r) => !(r.translated && r.title_ar));
      if (missing.length) {
        const localized = await localizeRecords(missing, opts);
        const byId = new Map(localized.map((r) => [r.id, r]));
        for (let i = 0; i < records.length; i += 1) if (byId.has(records[i].id)) records[i] = byId.get(records[i].id);
      }
    }
    return { records: records.slice(0, opts.limit || DEFAULTS.limit), meta };
  }

  const expansion = await expandQuery(queryAr, opts);
  meta.expansion = expansion;
  if (!expansion.keywords_en.length && !expansion.focus_en) {
    return { records: [], meta: { ...meta, errors: ['no_english_focus'] } };
  }

  const apiKey = opts.apiKey || opts.openalexApiKey || envApiKey();
  const filter = buildFilter(filters);
  const poolSize = Math.max(opts.poolSize, (opts.limit || 10) * 2);

  // Pass 1: keywords ANDed on title+abstract (precise).
  const keywordQuery = expansion.keywords_en.slice(0, 5).join(' ');
  const attempts = [];
  if (keywordQuery) attempts.push(buildUrl({ search: keywordQuery, filter, perPage: poolSize, apiKey }));
  // Pass 2 (only if thin): the whole translated question, best-match ordered.
  if (expansion.focus_en) attempts.push(buildUrl({ search: expansion.focus_en, filter, perPage: poolSize, apiKey }));

  const collected = [];
  const seen = new Set();
  for (let i = 0; i < attempts.length; i += 1) {
    if (i > 0 && collected.length >= opts.minCandidates) break;
    const res = await fetchWorks(attempts[i], { fetchImpl, timeoutMs: opts.requestTimeoutMs, signal: opts.signal });
    meta.requests += 1;
    if (res.budget && Number.isFinite(res.budget.remaining_usd)) meta.budget = res.budget;
    if (!res.ok) {
      meta.errors.push(res.error || 'openalex_error');
      if (res.status === 429 || res.status === 403 || res.status === 401) break; // never hammer a metered API
      continue;
    }
    for (const work of res.data?.results || []) {
      const record = mapWork(work);
      if (!record || seen.has(record.id) || !record.title_en) continue;
      seen.add(record.id);
      collected.push(record);
    }
  }

  const ctx = {
    terms: uniq([...expansion.keywords_en, ...tokensAr(queryAr)]),
    focusPhrase: expansion.focus_en,
    currentYear: new Date().getFullYear(),
  };
  let ranked = rankRecords(collected, ctx).slice(0, Math.max(opts.limit, opts.poolSize));

  if (ranked.length) {
    await cacheWrite(cacheKey, { records: ranked, expansion, stored_at: Date.now() }, opts);
  }

  const shouldTranslate = opts.translate !== false;
  if (shouldTranslate && ranked.length) {
    const toTranslate = ranked.slice(0, opts.limit || DEFAULTS.limit);
    const localized = await localizeRecords(toTranslate, opts);
    ranked = [...localized, ...ranked.slice(toTranslate.length)];
  }

  return { records: ranked.slice(0, opts.limit || DEFAULTS.limit), meta };
}

export default searchEnglish;
