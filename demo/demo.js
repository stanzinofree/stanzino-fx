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

  // Swatches carry their own palette class and data-sfx="confetti",
  // so a click previews the palette and selects it for the grid.
  var effects = document.getElementById('effects');
  var swatches = document.querySelectorAll('[data-palette]');
  Array.prototype.forEach.call(swatches, function (swatch) {
    swatch.addEventListener('click', function () {
      Array.prototype.forEach.call(swatches, function (other) {
        other.setAttribute('aria-pressed', String(other === swatch));
      });
      if (effects) effects.className = 'effects palette-' + swatch.getAttribute('data-palette');
    });
  });
})();
