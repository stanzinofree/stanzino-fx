(function () {
  'use strict';
  var toggle = document.getElementById('sound-toggle');
  if (!toggle || !window.sfx) return;
  toggle.addEventListener('click', function () {
    var on = window.sfx.sound(!window.sfx.sound());
    toggle.setAttribute('aria-pressed', String(on));
    toggle.textContent = 'Suoni 8-bit: ' + (on ? 'accesi' : 'spenti');
  });
})();
