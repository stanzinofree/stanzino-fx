/*! stanzino-fx — playful UI effects, zero dependencies — MIT */
(function (root) {
  'use strict';
  if (root.sfx) return;

  var MAX_PARTICLES = 400;
  var MAX_STEP = 0.05; // seconds; clamps big frame gaps (tab switch)
  var PALETTE_SIZE = 6;
  var FALLBACK_COLORS = ['#FF2E93', '#B6FF1A', '#00E1FF', '#FFE70F', '#7B2CFF', '#FF7A1A'];

  var registry = Object.create(null);
  var particles = [];
  var canvas = null;
  var context = null;
  var frameId = 0;
  var lastTime = 0;
  var pixelRatio = 1;

  var FADE_START = 0.7; // share of life at full strength before the tail fade

  // Path builders: draw() fills them and strokes the optional outline.
  var SHAPES = {
    rect: function (c, p) { c.beginPath(); c.rect(-p.size / 2, -p.size / 2, p.size, p.size); },
    strip: function (c, p) { c.beginPath(); c.rect(-p.size / 2, -p.size / 4, p.size, p.size / 2); },
    circle: function (c, p) { c.beginPath(); c.arc(0, 0, p.size / 2, 0, Math.PI * 2); },
    tri: function (c, p) {
      var h = p.size / 2;
      c.beginPath(); c.moveTo(0, -h); c.lineTo(h, h); c.lineTo(-h, h); c.closePath();
    }
  };

  function drawRing(c, p) {
    var width = Math.max(1, p.lineWidth || p.size / 8);
    c.beginPath();
    c.arc(0, 0, p.size / 2, 0, Math.PI * 2);
    if (p.outline) {
      c.lineWidth = width + (p.outlineWidth || 2) * 2;
      c.strokeStyle = p.outline;
      c.stroke();
      c.strokeStyle = p.color;
    }
    c.lineWidth = width;
    c.stroke();
  }

  function drawShape(c, p) {
    (SHAPES[p.shape] || SHAPES.rect)(c, p);
    c.fill();
    if (p.outline) {
      c.lineWidth = p.outlineWidth || 2;
      c.strokeStyle = p.outline;
      c.stroke();
    }
  }

  // Full strength for most of the life, then fade and shrink together.
  function tailOf(p) {
    var life = p.age / p.ttl;
    return life <= FADE_START ? 1 : Math.max(0, 1 - (life - FADE_START) / (1 - FADE_START));
  }

  var motionOverride = null; // null follows the OS setting

  function reducedMotion() {
    if (motionOverride !== null) return motionOverride;
    return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // sfx.reduceMotion(true|false) forces a mode, null returns to the OS setting.
  function setReducedMotion(value) {
    if (arguments.length) motionOverride = value === null ? null : !!value;
    return reducedMotion();
  }

  function readColors(el, fallback) {
    var style = root.getComputedStyle ? root.getComputedStyle(el) : null;
    var colors = [];
    for (var i = 1; i <= PALETTE_SIZE; i++) {
      var value = style ? String(style.getPropertyValue('--sfx-' + i) || '').trim() : '';
      colors.push(value || fallback[(i - 1) % fallback.length]);
    }
    return colors;
  }

  function centerOf(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function resize() {
    pixelRatio = root.devicePixelRatio || 1;
    canvas.width = Math.round(root.innerWidth * pixelRatio);
    canvas.height = Math.round(root.innerHeight * pixelRatio);
  }

  function ensureCanvas() {
    if (canvas) return;
    canvas = root.document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    // CSSOM writes are allowed under a strict CSP; style="" attributes are not.
    var s = canvas.style;
    s.position = 'fixed';
    s.left = '0';
    s.top = '0';
    s.width = '100%';
    s.height = '100%';
    s.pointerEvents = 'none';
    s.zIndex = '2147483647';
    root.document.body.appendChild(canvas);
    context = canvas.getContext('2d');
    resize();
    root.addEventListener('resize', resize);
  }

  function removeCanvas() {
    if (!canvas) return; // an ambient that never spawned has no canvas
    root.removeEventListener('resize', resize);
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
    context = null;
  }

  function withDefaults(p) {
    var defaults = {
      x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, drag: 0,
      size: 6, grow: 0, rotation: 0, spin: 0,
      ttl: 1, age: 0, color: FALLBACK_COLORS[0], shape: 'rect', fade: true, draw: null,
      outline: null, outlineWidth: 2, flip: 0
    };
    for (var key in p) defaults[key] = p[key];
    return defaults;
  }

  function spawn(p) {
    if (particles.length >= MAX_PARTICLES) return false;
    particles.push(withDefaults(p));
    ensureCanvas();
    startLoop();
    return true;
  }

  function startLoop() {
    if (frameId) return;
    lastTime = 0;
    frameId = root.requestAnimationFrame(tick);
  }

  function update(dt) {
    var kept = 0;
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.age += dt;
      if (p.age >= p.ttl) continue;
      var damping = Math.max(0, 1 - p.drag * dt);
      p.vx = (p.vx + p.ax * dt) * damping;
      p.vy = (p.vy + p.ay * dt) * damping;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;
      p.size = Math.max(0, p.size + p.grow * dt);
      particles[kept++] = p;
    }
    particles.length = kept;
  }

  function draw() {
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, root.innerWidth, root.innerHeight);
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var tail = p.fade ? tailOf(p) : 1;
      context.save();
      context.globalAlpha = tail;
      context.translate(p.x, p.y);
      context.rotate(p.rotation);
      // flip (rad/s) squashes one axis to fake a paper flake turning over.
      var flip = p.flip ? Math.cos(p.age * p.flip) : 1;
      var scale = p.shape === 'ring' ? 1 : 0.5 + 0.5 * tail; // rings keep growing
      context.scale(scale, scale * flip);
      context.fillStyle = p.color;
      context.strokeStyle = p.color;
      if (p.draw) p.draw(context, p);
      else if (p.shape === 'ring') drawRing(context, p);
      else drawShape(context, p);
      context.restore();
    }
  }

  function tick(time) {
    var dt = lastTime ? Math.min((time - lastTime) / 1000, MAX_STEP) : 1 / 60;
    lastTime = time;
    update(dt);
    runAmbient(dt);
    if (particles.length || ambient) {
      if (canvas) draw();
      frameId = root.requestAnimationFrame(tick);
    } else {
      frameId = 0;
      removeCanvas();
    }
  }

  function animateElement(el, keyframes, options) {
    return typeof el.animate === 'function' ? el.animate(keyframes, options) : null;
  }

  function random(min, max) { return min + Math.random() * (max - min); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  // Sound: off by default, synthesized with Web Audio, no audio files.
  var soundOn = false;
  var masterVolume = 1;
  var audio = null;

  function setSound(on, volume) {
    if (arguments.length) soundOn = !!on;
    if (typeof volume === 'number') masterVolume = Math.min(1, Math.max(0, volume));
    return soundOn;
  }

  function audioContext() {
    if (audio) return audio;
    var Ctor = root.AudioContext || root.webkitAudioContext;
    audio = Ctor ? new Ctor() : null;
    return audio;
  }

  // notes: [{ freq, to?, at?, duration?, wave?, volume? }], times in seconds.
  function playTones(notes) {
    if (!soundOn || !masterVolume || !audioContext()) return false;
    if (audio.state === 'suspended') audio.resume();
    var start = audio.currentTime;
    notes.forEach(function (note) {
      var begin = start + (note.at || 0);
      var end = begin + (note.duration || 0.1);
      var oscillator = audio.createOscillator();
      var gain = audio.createGain();
      oscillator.type = note.wave || 'square';
      oscillator.frequency.setValueAtTime(note.freq, begin);
      if (note.to) oscillator.frequency.exponentialRampToValueAtTime(note.to, end);
      gain.gain.setValueAtTime((note.volume || 0.12) * masterVolume, begin);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(begin);
      oscillator.stop(end);
    });
    return true;
  }

  function noMotion() { return null; }

  // Pixel font: 5x7 cells, so labels look the same on every OS and need no font file.
  // Each glyph is 7 rows, one base-32 digit per row (bit 4 = leftmost cell).
  var GLYPH_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?+-.,:/[]()<>_#=*%\'$&@^';
  var GLYPH_ROWS = 'ehhvhhhuhhuhhuehgggheuhhhhhuvgguggvvggugggehgnhhfhhhvhhhe44444e72222ichikokihggggggvhrllhhhhhpljhhehhhhheuhhugggehhhliduhhukihfgge11uv444444hhhhhhehhhhha4hhhlllahha4ahhhha4444v1248gvehjlphe4c4444eeh1248vv2421he26aiv22vgu11he68guhhev124888ehhehheehhf12c4444404eh12404044v440000v00000000cc0000c480cc0cc011248gge88888ee22222e24888428422248248g8428421248000000vaavavaa00v0v000level0op248j344800004fke5u4cik8lidehnlngf4ah0000';
  var GLYPH_WIDTH = 5;
  var GLYPH_HEIGHT = 7;
  var glyphCache = Object.create(null);

  // Lit cells of one character as [column, row] pairs; lowercase maps to uppercase,
  // unknown characters render as '?', space as nothing.
  function glyphCells(char) {
    var upper = char.toUpperCase();
    if (glyphCache[upper]) return glyphCache[upper];
    var index = GLYPH_CHARS.indexOf(upper);
    if (upper === ' ') index = -2;
    else if (index < 0) index = GLYPH_CHARS.indexOf('?');
    var cells = [];
    for (var row = 0; index >= 0 && row < GLYPH_HEIGHT; row++) {
      var bits = parseInt(GLYPH_ROWS.charAt(index * GLYPH_HEIGHT + row), 32);
      for (var col = 0; col < GLYPH_WIDTH; col++) {
        if (bits & (1 << (GLYPH_WIDTH - 1 - col))) cells.push([col, row]);
      }
    }
    glyphCache[upper] = cells;
    return cells;
  }

  // Particle draw: p.text in cells of p.size px, centred, outline pass then fill pass.
  function drawPixelText(c, p) {
    var cell = p.size;
    var text = String(p.text);
    var left = -((text.length * (GLYPH_WIDTH + 1) - 1) * cell) / 2;
    var top = -(GLYPH_HEIGHT * cell) / 2;
    var passes = p.outline ? [[p.outline, p.outlineWidth || Math.max(1, cell * 0.6)], [p.color, 0]] : [[p.color, 0]];
    passes.forEach(function (pass) {
      var grow = pass[1];
      // One path per pass: overlapping cells fill as a single shape, no antialias seams.
      c.beginPath();
      for (var i = 0; i < text.length; i++) {
        var x0 = left + i * (GLYPH_WIDTH + 1) * cell;
        glyphCells(text.charAt(i)).forEach(function (at) {
          c.rect(x0 + at[0] * cell - grow, top + at[1] * cell - grow, cell + grow * 2, cell + grow * 2);
        });
      }
      c.fillStyle = pass[0];
      c.fill('nonzero');
    });
  }

  // fx.text(x, y, 'LEVEL UP!', { size: 3, color, outline, ...particle fields }).
  // size is the cell in px (a glyph is 5x7 cells); default outline is the page ink.
  function spawnText(spawner, colors, x, y, text, options) {
    var p = { x: x, y: y, size: 3, ttl: 0.9, color: colors[0], outline: '#1B1033', text: String(text), draw: drawPixelText };
    for (var key in options) p[key] = options[key];
    return spawner(p);
  }

  // reduced: effect still runs (for its sound) but spawn/animate do nothing.
  // detail.value: 0..1 for ranges, checked for checkboxes/radios, raw value otherwise.
  // detail.speed: signed range ratio per second, for fling effects.
  function makeApi(el, origin, reduced, entry, detail) {
    var colors = readColors(el, entry.colors);
    var spawner = reduced ? noMotion : spawn;
    return {
      el: el,
      x: origin.x,
      y: origin.y,
      value: detail.value,
      speed: detail.speed || 0,
      reduced: reduced,
      colors: colors,
      spawn: spawner,
      text: function (x, y, text, options) { return spawnText(spawner, colors, x, y, text, options); },
      animate: reduced ? noMotion : function (keyframes, options) { return animateElement(el, keyframes, options); },
      random: random,
      pick: pick,
      tone: playTones
    };
  }

  function emit(el, names, point, detail) {
    if (!el) return false;
    var effects = String(names || '').split(/\s+/).filter(Boolean).map(function (name) {
      if (!registry[name]) root.console && root.console.warn('[sfx] unknown effect: ' + name);
      return registry[name];
    }).filter(Boolean);
    if (!effects.length) return false;

    var reduced = reducedMotion();
    if (reduced) {
      animateElement(el, [{ opacity: 1 }, { opacity: 0.6 }, { opacity: 1 }], { duration: 200 });
      if (!soundOn) return true;
    }

    var origin = point && typeof point.x === 'number' ? point : centerOf(el);
    effects.forEach(function (entry) {
      try {
        entry.fn(makeApi(el, origin, reduced, entry, detail || {}));
      } catch (error) {
        root.console && root.console.error('[sfx] effect failed', error);
      }
    });
    return true;
  }

  // Ambient: one page-wide effect re-run by the frame loop (snowfall, rain).
  // Silent, paused with the tab (requestAnimationFrame), off under reduced motion,
  // and held to half the particle budget so clicks still have room.
  var AMBIENT_STEP = 0.2; // seconds between runs
  var ambient = null;

  function runAmbient(dt) {
    if (!ambient || reducedMotion()) return;
    ambient.wait -= dt;
    if (ambient.wait > 0) return;
    ambient.wait = AMBIENT_STEP;
    var entry = registry[ambient.name]; // unknown until its pack loads: skip quietly
    if (!entry || particles.length >= MAX_PARTICLES / 2) return;
    var el = root.document.documentElement;
    var api = makeApi(el, { x: root.innerWidth / 2, y: 0 }, false, entry, { value: ambient.density });
    api.tone = noMotion;
    api.animate = noMotion;
    try {
      entry.fn(api);
    } catch (error) {
      root.console && root.console.error('[sfx] ambient failed', error);
    }
  }

  // sfx.ambient('snowfall', 0.5) starts (density 0..1, fx.value), sfx.ambient(null) stops.
  function setAmbient(name, density) {
    if (arguments.length) {
      var amount = typeof density === 'number' && !isNaN(density) ? Math.min(1, Math.max(0, density)) : 1;
      ambient = name ? { name: String(name), density: amount, wait: 0 } : null;
      if (ambient) startLoop();
    }
    return ambient ? ambient.name : null;
  }

  // <body data-sfx-ambient="snowfall" data-sfx-density="0.5">
  function ambientFrom(el) {
    var name = el && el.getAttribute('data-sfx-ambient');
    if (!name) return setAmbient(null);
    setAmbient(name, parseFloat(el.getAttribute('data-sfx-density')));
  }

  // options.colors: pack palette used when --sfx-N is not set.
  function register(name, fn, options) {
    if (typeof name !== 'string' || !name) throw new TypeError('sfx.register: name must be a non-empty string');
    if (typeof fn !== 'function') throw new TypeError('sfx.register: effect must be a function');
    var colors = options && Array.isArray(options.colors) && options.colors.length ? options.colors.slice() : FALLBACK_COLORS;
    registry[name] = { fn: fn, colors: colors };
  }

  function isDisabled(el) {
    return el.disabled === true || el.getAttribute('aria-disabled') === 'true';
  }

  function closestWith(node, attribute) {
    return node && node.closest ? node.closest('[' + attribute + ']') : null;
  }

  function onClick(event) {
    var target = closestWith(event.target, 'data-sfx');
    if (!target || isDisabled(target)) return;
    // detail === 0 means keyboard activation: no pointer, burst from the element center.
    var point = event.detail === 0 ? null : { x: event.clientX, y: event.clientY };
    emit(target, target.getAttribute('data-sfx'), point);
  }

  // Native controls: data-sfx-input fires while the value changes (throttled),
  // data-sfx-change fires on commit (a range commits on release).
  var INPUT_THROTTLE_MS = 60;
  var FLING_WINDOW_MS = 120; // a release counts as a fling only if the thumb was still moving
  // Native thumbs are ~16px; styled thumbs declare --sfx-thumb-size. Horizontal, LTR only.
  var DEFAULT_THUMB = 16;

  function thumbHalf(el) {
    var style = root.getComputedStyle ? root.getComputedStyle(el) : null;
    var size = style ? parseFloat(style.getPropertyValue('--sfx-thumb-size')) : NaN;
    return (isNaN(size) ? DEFAULT_THUMB : size) / 2;
  }
  var controlState = typeof WeakMap === 'function' ? new WeakMap() : null;

  function rangeRatio(el) {
    var min = parseFloat(el.min);
    var max = parseFloat(el.max);
    if (isNaN(min)) min = 0;
    if (isNaN(max)) max = 100;
    var ratio = (parseFloat(el.value) - min) / (max - min);
    return max > min && !isNaN(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  }

  function controlDetail(el) {
    if (el.type === 'range') return { value: rangeRatio(el) };
    if (el.type === 'checkbox' || el.type === 'radio') return { value: el.checked };
    return { value: el.value };
  }

  function controlPoint(el, detail) {
    if (el.type !== 'range') return null;
    var r = el.getBoundingClientRect();
    var half = thumbHalf(el);
    return { x: r.left + half + detail.value * (r.width - 2 * half), y: r.top + r.height / 2 };
  }

  // Smoothed signed speed of a range, tracked even when the input effect is throttled.
  function trackRange(el, value, time) {
    var state = controlState.get(el) || { speed: 0 };
    // After a pause the old speed is stale: start smoothing from rest.
    if (state.time !== undefined && time - state.time > FLING_WINDOW_MS) state.speed = 0;
    if (state.time !== undefined && time > state.time) {
      var instant = (value - state.value) / ((time - state.time) / 1000);
      state.speed = state.speed * 0.5 + instant * 0.5;
    }
    state.value = value;
    state.time = time;
    controlState.set(el, state);
    return state;
  }

  function onInput(event) {
    var el = event.target;
    if (!el || !el.getAttribute || isDisabled(el)) return;
    var names = el.getAttribute('data-sfx-input');
    var detail = controlDetail(el);
    var state = el.type === 'range' && controlState ? trackRange(el, detail.value, event.timeStamp) : null;
    if (!names) return;
    if (state) {
      if (state.emitted !== undefined && event.timeStamp - state.emitted < INPUT_THROTTLE_MS) return;
      state.emitted = event.timeStamp;
      detail.speed = state.speed;
    }
    emit(el, names, controlPoint(el, detail), detail);
  }

  function onChange(event) {
    var el = event.target;
    if (!el || !el.getAttribute || isDisabled(el)) return;
    var names = el.getAttribute('data-sfx-change');
    if (!names) return;
    var detail = controlDetail(el);
    var state = controlState && controlState.get(el);
    detail.speed = state && event.timeStamp - state.time <= FLING_WINDOW_MS ? state.speed : 0;
    emit(el, names, controlPoint(el, detail), detail);
  }

  // Script-driven state: data-sfx-complete fires when a progress reaches its max,
  // data-sfx-show when an element appears (hidden removed, open set, popover shown).
  var completed = typeof WeakMap === 'function' ? new WeakMap() : null;

  function progressRatio(el) {
    var aria = el.hasAttribute('aria-valuenow');
    var value = parseFloat(el.getAttribute(aria ? 'aria-valuenow' : 'value'));
    var max = parseFloat(el.getAttribute(aria ? 'aria-valuemax' : 'max'));
    if (isNaN(max)) max = aria ? 100 : 1; // ARIA defaults to 100, <progress> to 1
    return isNaN(value) || max <= 0 ? 0 : value / max;
  }

  function onProgress(el) {
    var done = progressRatio(el) >= 1;
    var already = completed.get(el) === true;
    completed.set(el, done);
    if (!done || already) return;
    var r = el.getBoundingClientRect();
    var point = { x: r.right - Math.min(12, r.width / 2), y: r.top + r.height / 2 };
    emit(el, el.getAttribute('data-sfx-complete'), point, { value: 1 });
  }

  function becameVisible(record) {
    var el = record.target;
    if (record.attributeName === 'hidden') return record.oldValue !== null && !el.hasAttribute('hidden');
    return record.oldValue === null && el.hasAttribute('open');
  }

  function onMutations(records) {
    records.forEach(function (record) {
      var el = record.target;
      var name = record.attributeName;
      if (name === 'data-sfx-ambient') {
        ambientFrom(el);
      } else if (name === 'value' || name === 'aria-valuenow') {
        if (el.hasAttribute('data-sfx-complete') && completed) onProgress(el);
      } else if (el.hasAttribute('data-sfx-show') && becameVisible(record)) {
        emit(el, el.getAttribute('data-sfx-show'), null, { value: true });
      }
    });
  }

  // Popovers open without an attribute change; their toggle event does not bubble.
  function onPopoverToggle(event) {
    var el = event.target;
    if (!el || !el.hasAttribute || !el.hasAttribute('popover') || event.newState !== 'open') return;
    if (el.hasAttribute('data-sfx-show')) emit(el, el.getAttribute('data-sfx-show'), null, { value: true });
  }

  if (root.document) {
    root.document.addEventListener('click', onClick);
    root.document.addEventListener('input', onInput);
    root.document.addEventListener('change', onChange);
    root.document.addEventListener('toggle', onPopoverToggle, true);
    if (typeof root.MutationObserver === 'function' && root.document.documentElement) {
      new root.MutationObserver(onMutations).observe(root.document.documentElement, {
        subtree: true, attributes: true, attributeOldValue: true,
        attributeFilter: ['value', 'aria-valuenow', 'hidden', 'open', 'data-sfx-ambient']
      });
    }
    if (typeof root.document.querySelector === 'function') {
      var readAmbient = function () { ambientFrom(root.document.querySelector('[data-sfx-ambient]')); };
      if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', readAmbient);
      else readAmbient();
    }
  }

  root.sfx = {
    version: '0.4.0',
    emit: emit,
    register: register,
    sound: setSound,
    reduceMotion: setReducedMotion,
    ambient: setAmbient,
    has: function (name) { return !!registry[name]; },
    glyphs: GLYPH_CHARS,
    stats: function () { return { particles: particles.length, canvas: !!canvas }; }
  };
})(globalThis);
