// شريط تثبيت مؤدب أسفل الشاشة — يظهر مرة واحدة، والرفض محفوظ
(function () {
  var KEY = 'fh-install-dismissed';
  var deferred = null;
  function build() {
    if (document.getElementById('fh-install')) return;
    var el = document.createElement('div');
    el.id = 'fh-install';
    el.innerHTML = '<span>ثبّت الفهرست على شاشتك</span><button type="button" id="fh-install-btn">تثبيت</button><button type="button" id="fh-install-x" aria-label="إغلاق">×</button>';
    document.body.appendChild(el);
    el.querySelector('#fh-install-x').addEventListener('click', function () {
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
      el.remove();
    });
    el.querySelector('#fh-install-btn').addEventListener('click', function () {
      if (deferred) { try { deferred.prompt(); } catch (e) {} deferred = null; }
      el.remove();
    });
  }
  window.showInstallBanner = function () {
    try { if (localStorage.getItem(KEY)) return null; } catch (e) {}
    build(); return document.getElementById('fh-install');
  };
  addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferred = e; window.showInstallBanner();
  });
  try { if (matchMedia('(display-mode: standalone)').matches) localStorage.setItem(KEY, '1'); } catch (e) {}
})();
