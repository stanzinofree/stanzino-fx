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
  var effects = document.getElementById('demo');
  var swatches = document.querySelectorAll('[data-palette]');
  Array.prototype.forEach.call(swatches, function (swatch) {
    swatch.addEventListener('click', function () {
      Array.prototype.forEach.call(swatches, function (other) {
        other.setAttribute('aria-pressed', String(other === swatch));
      });
      if (effects) effects.className = 'palette-' + swatch.getAttribute('data-palette');
    });
  });

  // Slider: show the value and paint the filled part of the track.
  var volume = document.getElementById('volume');
  var output = document.getElementById('volume-value');
  function paintVolume() {
    volume.style.setProperty('--fill', volume.value + '%');
    if (output) output.textContent = volume.value + '%';
  }
  if (volume) {
    volume.addEventListener('input', paintVolume);
    paintVolume();
  }

  // Progress: loads in surges; reaching 100 fires data-sfx-complete.
  var load = document.getElementById('load');
  var loadStart = document.getElementById('load-start');
  var loadTimer = null;
  if (load && loadStart) {
    loadStart.addEventListener('click', function () {
      clearInterval(loadTimer);
      load.value = 0;
      loadTimer = setInterval(function () {
        load.value = Math.min(100, load.value + 6 + Math.random() * 16);
        load.textContent = Math.round(load.value) + '%';
        if (load.value >= 100) clearInterval(loadTimer);
      }, 180);
    });
  }

  // Toast: removing hidden fires data-sfx-show; hidden again after a moment.
  var toast = document.getElementById('toast');
  var toastOpen = document.getElementById('toast-open');
  var toastTimer = null;
  if (toast && toastOpen) {
    toastOpen.addEventListener('click', function () {
      clearTimeout(toastTimer);
      toast.hidden = true;
      requestAnimationFrame(function () { toast.hidden = false; });
      toastTimer = setTimeout(function () { toast.hidden = true; }, 2600);
    });
  }

  // Tooltip: shown on hover and focus, hidden on leave, blur and Escape.
  var tip = document.getElementById('tip');
  var tipOpen = document.getElementById('tip-open');
  if (tip && tipOpen) {
    var show = function () { tip.hidden = false; };
    var hide = function () { tip.hidden = true; };
    tipOpen.addEventListener('pointerenter', show);
    tipOpen.addEventListener('focus', show);
    tipOpen.addEventListener('pointerleave', hide);
    tipOpen.addEventListener('blur', hide);
    tipOpen.addEventListener('keydown', function (event) { if (event.key === 'Escape') hide(); });
  }
})();
