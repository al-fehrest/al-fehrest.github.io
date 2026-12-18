/* إعدادات الكشاف — العنوان الوحيد اللي بيتغيّر.
   apiUrl فاضي = وضع تجريبي على الملف النموذجي.
   apiUrl: عنوان نقطة السؤال. سيبها فاضية تشتغل على الملف النموذجي.
   مثال: "https://alkashaf.<account>.workers.dev/api/ask" أو "/api/ask" لو نفس النطاق. */
export const CONFIG = {
  apiUrl: "https://alkashaf.osamafawzy457.workers.dev/api/ask",
  siteBase: "https://osamafwz.github.io/alfihrist/",
  timeoutMs: 30000
};

export const MODE = CONFIG.apiUrl ? "api" : "demo";
