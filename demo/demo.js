(function () {
  'use strict';
  var sfx = window.sfx;
  if (!sfx) return;

  function bindToggle(id, read, write) {
    var button = document.getElementById(id);
    if (!button) return;
    button.addEventListener('click', function () {
      button.setAttribute('aria-pressed', String(write(!read())));
    });
  }

  bindToggle('sound-toggle', function () { return sfx.sound(); }, function (on) { return sfx.sound(on); });
  // The demo toggle forces reduced motion on, or hands control back to the OS.
  var forced = false;
  bindToggle('motion-toggle', function () { return forced; }, function (on) {
    forced = on;
    sfx.reduceMotion(on ? true : null);
    return forced;
  });

  var palette = document.getElementById('palette');
  var effects = document.getElementById('effects');
  if (palette && effects) {
    palette.addEventListener('change', function () {
      effects.className = 'effects palette-' + palette.value;
    });
  }
})();
