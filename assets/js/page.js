// copy-to-clipboard for citation blocks
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-copy]');
  if (!b) return;
  var src = document.getElementById(b.getAttribute('data-copy'));
  if (!src) return;
  var text = src.innerText.trim();
  var done = function () {
    var old = b.textContent;
    b.textContent = 'تم النسخ';
    setTimeout(function () { b.textContent = old; }, 1600);
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done, function(){});
  } else {
    var ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (err) {}
    document.body.removeChild(ta);
  }
});
