// مؤشر تحميل البحث — أمر المولى: يبان بس لو البحث اتأخر، وبألوان البالتة (كريمي/أخضر/ذهبي) وفيها حركة.
// الطريقة: شريط رفيع تحت خانة البحث + كروت هيكلية في مكان النتائج بنفس شكل الكروت الحقيقية.
// قاعدة المولى: مفيش أي حاجة تظهر لو البحث خلص في أقل من ~150 مللي، ولو ظهرت تفضل مدة كافية للعين.
(function () {
  var DELAY = 150;      // ms قبل ما نعرض حاجة
  var MIN_SHOW = 480;   // ms أقل مدة تفضل فيها ظاهرة بعد ما تظهر
  var startedAt = 0, timer = null, shownAt = 0, el = null;

  function bar(on) {
    var b = document.getElementById('loadbar');
    if (b) b.classList.toggle('on', !!on);
  }

  function skeleton(n) {
    var one = '<div class="sk-card"><div class="sk-line w40"></div><div class="sk-line w80"></div><div class="sk-line w60"></div><div class="sk-line w25"></div></div>';
    var out = '';
    for (var i = 0; i < (n || 5); i++) out += one;
    return out;
  }

  function begin(listEl) {
    el = listEl || el;
    if (!el) return;
    if (timer) clearTimeout(timer);
    startedAt = (window.performance && performance.now()) || Date.now();
    shownAt = 0;
    el.setAttribute('aria-busy', 'true');
    timer = setTimeout(function () {
      timer = null;
      if (!el) return;
      el.innerHTML = skeleton(5);
      shownAt = (window.performance && performance.now()) || Date.now();
      bar(true);
    }, DELAY);
  }

  function end() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (el) el.removeAttribute('aria-busy');
    if (!shownAt) { bar(false); return; }
    var now = (window.performance && performance.now()) || Date.now();
    var left = MIN_SHOW - (now - shownAt);
    if (left <= 0) { bar(false); shownAt = 0; return; }
    setTimeout(function () { bar(false); shownAt = 0; }, left);
  }

  window.FHLOAD = { begin: begin, end: end };
})();
