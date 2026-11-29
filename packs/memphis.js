/*! stanzino-fx pack: Memphis — MIT */
(function (root) {
  'use strict';
  var sfx = root.sfx;
  if (!sfx) {
    if (root.console) root.console.warn('[sfx] memphis pack loaded before stanzino-fx.js');
    return;
  }

  var TAU = Math.PI * 2;
  // Memphis draws every shape with a dark ink line; it also keeps the
  // particles readable over busy, confetti-like backgrounds.
  var INK = '#1B1033';

  function burst(fx, count, build) {
    for (var i = 0; i < count; i++) {
      var angle = (i / count) * TAU + fx.random(-0.15, 0.15);
      fx.spawn(build(angle, i));
    }
  }

  // Stroke twice: a wide ink line, then the colour on top.
  function inkStroke(c, p, width) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.lineWidth = width + 4;
    c.strokeStyle = INK;
    c.stroke();
    c.lineWidth = width;
    c.strokeStyle = p.color;
    c.stroke();
  }

  function drawZigzag(c, p) {
    var step = p.size / 2;
    c.beginPath();
    c.moveTo(-p.size * 1.5, 0);
    for (var i = 1; i <= 6; i++) c.lineTo(-p.size * 1.5 + i * step, i % 2 ? -step / 2 : step / 2);
    inkStroke(c, p, Math.max(3, p.size / 4));
  }

  function drawRay(c, p) {
    c.beginPath();
    c.rect(p.size * 1.2, -p.size / 5, p.size * 3, p.size / 2.5);
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = INK;
    c.stroke();
  }

  // Counter-clockwise arrow: a 3/4 arc with a head at its start.
  function drawUndoArrow(c, p) {
    var r = p.size / 2;
    c.beginPath();
    c.arc(0, 0, r, Math.PI * 0.25, Math.PI * 1.75);
    inkStroke(c, p, Math.max(4, p.size / 7));
    var hx = Math.cos(Math.PI * 0.25) * r;
    var hy = Math.sin(Math.PI * 0.25) * r;
    var head = p.size / 4;
    c.beginPath();
    c.moveTo(hx - head, hy - head * 0.2);
    c.lineTo(hx, hy);
    c.lineTo(hx + head * 0.2, hy - head);
    inkStroke(c, p, Math.max(4, p.size / 7));
  }

  function drawCross(c, p) {
    var h = p.size / 2;
    c.beginPath();
    c.moveTo(-h, -h); c.lineTo(h, h);
    c.moveTo(h, -h); c.lineTo(-h, h);
    inkStroke(c, p, Math.max(5, p.size / 6));
  }

  function drawCheck(c, p) {
    var h = p.size / 2;
    c.beginPath();
    c.moveTo(-h, 0);
    c.lineTo(-h * 0.25, h * 0.7);
    c.lineTo(h, -h * 0.7);
    inkStroke(c, p, Math.max(5, p.size / 6));
  }

  function drawStar(c, p) {
    var outer = p.size / 2;
    var inner = outer * 0.45;
    c.beginPath();
    for (var i = 0; i < 10; i++) {
      var r = i % 2 ? inner : outer;
      var a = -Math.PI / 2 + i * Math.PI / 5;
      c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    c.lineWidth = 2;
    c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.stroke();
  }

  sfx.register('confetti', function (fx) {
    fx.tone([{ freq: 523, duration: 0.07, wave: 'triangle' }, { freq: 659, at: 0.06, duration: 0.07, wave: 'triangle' }, { freq: 784, at: 0.12, duration: 0.12, wave: 'triangle' }]);
    fx.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(1.1, 0.9)' },
      { transform: 'scale(1)' }
    ], { duration: 260, easing: 'ease-out' });
    for (var i = 0; i < 36; i++) {
      var angle = -Math.PI / 2 + fx.random(-0.9, 0.9);
      var speed = fx.random(360, 760);
      var shape = fx.pick(['strip', 'strip', 'rect', 'tri', 'circle']);
      fx.spawn({
        x: fx.x, y: fx.y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        ay: 1100, drag: 1.6,
        size: fx.random(10, 16), shape: shape,
        rotation: fx.random(0, TAU), spin: fx.random(-8, 8),
        flip: shape === 'circle' ? 0 : fx.random(8, 16),
        ttl: fx.random(1.3, 1.9), color: fx.pick(fx.colors), outline: INK
      });
    }
  });

  sfx.register('zigzag', function (fx) {
    fx.tone([{ freq: 900, to: 300, duration: 0.18, wave: 'sawtooth', volume: 0.06 }]);
    burst(fx, 8, function (angle, i) {
      return {
        x: fx.x, y: fx.y,
        vx: Math.cos(angle) * 300, vy: Math.sin(angle) * 300,
        drag: 3, size: 16, rotation: angle, spin: fx.random(-2, 2),
        ttl: 0.8, color: fx.colors[i % fx.colors.length], draw: drawZigzag
      };
    });
  });

  sfx.register('pop', function (fx) {
    fx.tone([{ freq: 420, to: 980, duration: 0.08 }]);
    fx.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(1.15)' },
      { transform: 'scale(0.96)' },
      { transform: 'scale(1)' }
    ], { duration: 320, easing: 'ease-out' });
    fx.spawn({ x: fx.x, y: fx.y, size: 12, grow: 260, shape: 'ring', lineWidth: 6, ttl: 0.45, color: fx.colors[0], outline: INK });
    burst(fx, 12, function (angle, i) {
      return {
        x: fx.x, y: fx.y,
        vx: Math.cos(angle) * 380, vy: Math.sin(angle) * 380,
        drag: 4, size: 12, shape: 'circle',
        ttl: 0.6, color: fx.colors[(i % (fx.colors.length - 1)) + 1], outline: INK
      };
    });
  });

  sfx.register('stamp', function (fx) {
    fx.tone([{ freq: 140, to: 60, duration: 0.14, volume: 0.2 }]);
    fx.animate([
      { transform: 'scale(1.35) rotate(-8deg)', opacity: 0.4 },
      { transform: 'scale(0.95) rotate(-3deg)', opacity: 1, offset: 0.6 },
      { transform: 'scale(1) rotate(0deg)' }
    ], { duration: 280, easing: 'cubic-bezier(.2,.9,.3,1.4)' });
    fx.spawn({ x: fx.x, y: fx.y, size: 20, grow: 200, shape: 'ring', lineWidth: 8, ttl: 0.55, color: fx.colors[4], outline: INK });
    burst(fx, 14, function (angle) {
      var speed = fx.random(420, 600);
      return {
        x: fx.x, y: fx.y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        drag: 4, size: fx.random(10, 15), shape: fx.pick(['tri', 'rect']),
        rotation: angle, spin: fx.random(-8, 8), ttl: 0.65, color: fx.pick(fx.colors), outline: INK
      };
    });
  });

  sfx.register('sun-burst', function (fx) {
    fx.tone([{ freq: 330, to: 1320, duration: 0.35, wave: 'triangle', volume: 0.08 }]);
    var rayColors = [fx.colors[0], fx.colors[4], fx.colors[2], fx.colors[5]];
    var spin = fx.random(-1.2, 1.2);
    burst(fx, 16, function (angle, i) {
      return {
        x: fx.x, y: fx.y, size: 10, grow: 36,
        rotation: angle, spin: spin, ttl: 0.85,
        color: rayColors[i % rayColors.length], draw: drawRay
      };
    });
    fx.spawn({ x: fx.x, y: fx.y, size: 22, grow: 24, shape: 'circle', ttl: 0.6, color: fx.colors[3], outline: INK, outlineWidth: 3 });
  });
  // Undo: particles rewind into the element while an arrow turns back.
  sfx.register('undo', function (fx) {
    fx.tone([{ freq: 880, to: 330, duration: 0.18, volume: 0.08 }, { freq: 660, at: 0.16, duration: 0.06, volume: 0.06 }]);
    fx.animate([
      { transform: 'translateX(0) rotate(0deg)' },
      { transform: 'translateX(-6px) rotate(-4deg)', offset: 0.4 },
      { transform: 'translateX(0) rotate(0deg)' }
    ], { duration: 360, easing: 'ease-out' });
    var radius = 90;
    var travel = 0.45;
    burst(fx, 14, function (angle, i) {
      return {
        x: fx.x + Math.cos(angle) * radius, y: fx.y + Math.sin(angle) * radius,
        vx: -Math.cos(angle) * radius / travel, vy: -Math.sin(angle) * radius / travel,
        size: 10, shape: i % 2 ? 'circle' : 'rect', rotation: angle, spin: -6,
        ttl: travel, color: fx.colors[i % fx.colors.length], outline: INK
      };
    });
    fx.spawn({ x: fx.x, y: fx.y, size: 64, spin: -7, ttl: 0.65, color: fx.colors[4], draw: drawUndoArrow });
  });

  // Close: a big ink-edged X snaps in, four shards fly off its corners.
  sfx.register('close', function (fx) {
    fx.tone([{ freq: 520, duration: 0.05 }, { freq: 260, at: 0.06, duration: 0.08 }]);
    fx.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(0.9)', offset: 0.35 },
      { transform: 'scale(1)' }
    ], { duration: 260, easing: 'ease-out' });
    fx.spawn({ x: fx.x, y: fx.y, size: 34, grow: 150, rotation: -0.3, spin: 0.6, ttl: 0.55, color: fx.colors[3], draw: drawCross });
    for (var i = 0; i < 4; i++) {
      var angle = Math.PI / 4 + i * Math.PI / 2;
      fx.spawn({
        x: fx.x, y: fx.y, vx: Math.cos(angle) * 460, vy: Math.sin(angle) * 460,
        drag: 4, size: 12, shape: 'tri', rotation: angle + Math.PI / 2,
        ttl: 0.55, color: fx.colors[(i + 1) % fx.colors.length], outline: INK
      });
    }
  });

  // Delete: the element shakes and squashes, then crumbles downward.
  sfx.register('delete', function (fx) {
    fx.tone([{ freq: 200, to: 50, duration: 0.25, wave: 'sawtooth', volume: 0.12 }, { freq: 90, at: 0.05, duration: 0.08, volume: 0.1 }]);
    fx.animate([
      { transform: 'translateX(0) scaleY(1)' },
      { transform: 'translateX(-4px) scaleY(1)', offset: 0.15 },
      { transform: 'translateX(4px) scaleY(1)', offset: 0.3 },
      { transform: 'translateX(0) scaleY(0.88)', offset: 0.55 },
      { transform: 'translateX(0) scaleY(1)' }
    ], { duration: 420, easing: 'ease-out' });
    var rect = fx.el.getBoundingClientRect();
    for (var i = 0; i < 22; i++) {
      fx.spawn({
        x: rect.left + fx.random(0, rect.width), y: rect.top + rect.height * fx.random(0.4, 1),
        vx: fx.random(-120, 120), vy: fx.random(-220, -40), ay: 1300,
        size: fx.random(8, 14), shape: fx.pick(['rect', 'tri']),
        rotation: fx.random(0, TAU), spin: fx.random(-10, 10),
        ttl: fx.random(0.8, 1.2), color: fx.pick(fx.colors), outline: INK
      });
    }
    for (var j = 0; j < 5; j++) {
      fx.spawn({
        x: rect.left + rect.width * (j + 0.5) / 5, y: rect.bottom, vy: fx.random(-60, -20), vx: fx.random(-60, 60),
        drag: 2, size: fx.random(8, 12), grow: 60, shape: 'ring', lineWidth: 3, ttl: 0.6, color: fx.colors[2], outline: INK
      });
    }
  });
  // Slider, while dragging (data-sfx-input): sparks trail the thumb, pitch follows the value.
  sfx.register('slide', function (fx) {
    var ratio = typeof fx.value === 'number' ? fx.value : 0.5;
    var behind = fx.speed < 0 ? 1 : -1;
    var color = fx.colors[Math.min(fx.colors.length - 1, Math.floor(ratio * fx.colors.length))];
    fx.tone([{ freq: 300 + ratio * 900, duration: 0.03, volume: 0.04 }]);
    for (var i = 0; i < 4; i++) {
      fx.spawn({
        x: fx.x, y: fx.y, vx: behind * fx.random(60, 180), vy: fx.random(-170, -40), ay: 700,
        size: fx.random(6, 10), shape: fx.pick(['tri', 'rect', 'circle']), spin: fx.random(-10, 10),
        ttl: 0.45, color: color, outline: INK
      });
    }
  });

  // Slider, on release (data-sfx-change): a fling bursts along the motion, a still release settles.
  sfx.register('fling', function (fx) {
    var speed = Math.abs(fx.speed);
    if (speed < 1.5) {
      fx.tone([{ freq: 520, duration: 0.05, wave: 'triangle', volume: 0.06 }]);
      fx.spawn({ x: fx.x, y: fx.y, size: 10, grow: 140, shape: 'ring', lineWidth: 4, ttl: 0.3, color: fx.colors[2], outline: INK });
      return;
    }
    var ahead = fx.speed > 0 ? 1 : -1;
    var power = Math.min(2, speed / 4);
    fx.tone([{ freq: 400, to: 400 + 800 * power, duration: 0.18, volume: 0.08 }]);
    fx.animate([
      { transform: 'translateX(0)' },
      { transform: 'translateX(' + ahead * 6 + 'px)' },
      { transform: 'translateX(0)' }
    ], { duration: 260, easing: 'ease-out' });
    var count = Math.min(30, Math.round(10 + speed * 3));
    for (var i = 0; i < count; i++) {
      fx.spawn({
        x: fx.x, y: fx.y,
        vx: ahead * fx.random(300, 650) * (0.6 + power / 2), vy: fx.random(-260, 200), ay: 600, drag: 2.5,
        size: fx.random(10, 16), shape: fx.pick(['strip', 'strip', 'tri']), rotation: fx.random(-0.4, 0.4),
        spin: fx.random(-6, 6), flip: fx.random(8, 14), ttl: fx.random(0.6, 0.9),
        color: fx.pick(fx.colors), outline: INK
      });
    }
  });
  // Checkbox (data-sfx-change): a tick pops on check, a small puff drops on uncheck.
  sfx.register('check', function (fx) {
    if (fx.value === false) {
      fx.tone([{ freq: 520, to: 300, duration: 0.08, wave: 'triangle', volume: 0.06 }]);
      for (var k = 0; k < 4; k++) {
        fx.spawn({ x: fx.x + fx.random(-8, 8), y: fx.y, vx: fx.random(-60, 60), vy: fx.random(-80, -20), ay: 900,
          size: fx.random(5, 8), shape: 'circle', ttl: 0.45, color: fx.colors[5], outline: INK });
      }
      return;
    }
    fx.tone([{ freq: 660, duration: 0.05, wave: 'triangle' }, { freq: 990, at: 0.05, duration: 0.09, wave: 'triangle' }]);
    fx.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' });
    fx.spawn({ x: fx.x + 4, y: fx.y - 10, size: 22, grow: 30, rotation: -0.1, ttl: 0.55, color: fx.colors[1], draw: drawCheck });
    burst(fx, 8, function (angle, i) {
      return { x: fx.x, y: fx.y, vx: Math.cos(angle) * 240, vy: Math.sin(angle) * 240, drag: 5,
        size: 7, shape: i % 2 ? 'circle' : 'tri', rotation: angle, ttl: 0.4, color: fx.colors[i % fx.colors.length], outline: INK };
    });
  });

  // Switch (data-sfx-change on a role="switch" checkbox): sparks follow the knob.
  sfx.register('toggle', function (fx) {
    var rect = fx.el.getBoundingClientRect();
    var on = fx.value !== false;
    var knobX = on ? rect.right - rect.height / 2 : rect.left + rect.height / 2;
    var y = rect.top + rect.height / 2;
    if (!on) {
      fx.tone([{ freq: 440, to: 180, duration: 0.12, wave: 'triangle', volume: 0.07 }]);
      fx.spawn({ x: knobX, y: y, size: rect.height, grow: -rect.height * 2, shape: 'ring', lineWidth: 3, ttl: 0.35, color: fx.colors[2], outline: INK });
      return;
    }
    fx.tone([{ freq: 330, to: 880, duration: 0.12 }, { freq: 1320, at: 0.1, duration: 0.06, volume: 0.06 }]);
    fx.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 200, easing: 'ease-out' });
    for (var i = 0; i < 10; i++) {
      var angle = fx.random(-0.9, 0.9);
      var speed = fx.random(200, 420);
      fx.spawn({ x: knobX, y: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 4,
        size: fx.random(8, 12), shape: fx.pick(['strip', 'tri']), rotation: angle, ttl: 0.45,
        color: fx.pick(fx.colors), outline: INK });
    }
    fx.spawn({ x: knobX, y: y, size: rect.height, grow: 120, shape: 'ring', lineWidth: 4, ttl: 0.35, color: fx.colors[1], outline: INK });
  });

  // Radio (data-sfx-change): a ring and a few dots around the chosen option.
  sfx.register('pick', function (fx) {
    fx.tone([{ freq: 784, duration: 0.07, wave: 'triangle' }]);
    fx.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
    fx.spawn({ x: fx.x, y: fx.y, size: 14, grow: 120, shape: 'ring', lineWidth: 4, ttl: 0.35, color: fx.colors[4], outline: INK });
    burst(fx, 6, function (angle, i) {
      return { x: fx.x, y: fx.y, vx: Math.cos(angle) * 200, vy: Math.sin(angle) * 200, drag: 6,
        size: 7, shape: 'circle', ttl: 0.35, color: fx.colors[i % fx.colors.length], outline: INK };
    });
  });
  // Progress (data-sfx-complete): ribbons stream from the end of the bar.
  sfx.register('finish', function (fx) {
    fx.tone([523, 659, 784, 1047].map(function (freq, i) {
      return { freq: freq, at: i * 0.06, duration: i === 3 ? 0.2 : 0.06, wave: 'triangle', volume: 0.08 };
    }));
    fx.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(1.4)' }, { transform: 'scaleY(1)' }], { duration: 300, easing: 'ease-out' });
    fx.spawn({ x: fx.x, y: fx.y, size: 16, grow: 160, shape: 'ring', lineWidth: 5, ttl: 0.4, color: fx.colors[1], outline: INK });
    for (var i = 0; i < 24; i++) {
      var angle = -Math.PI / 2 + fx.random(-1.2, 1.2);
      var speed = fx.random(260, 560);
      fx.spawn({
        x: fx.x, y: fx.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, ay: 900, drag: 1.5,
        size: fx.random(10, 15), shape: 'strip', rotation: angle, spin: fx.random(-6, 6), flip: fx.random(8, 14),
        ttl: fx.random(0.9, 1.3), color: fx.pick(fx.colors), outline: INK
      });
    }
  });

  // Rating (data-sfx-change on star radios): more stars for a higher value, a full burst at the top.
  sfx.register('star', function (fx) {
    var rating = Math.max(1, Math.min(5, parseInt(fx.el.value, 10) || 1));
    var notes = [523, 587, 659, 784, 1047].slice(0, rating);
    fx.tone(notes.map(function (freq, i) { return { freq: freq, at: i * 0.05, duration: 0.07, wave: 'triangle', volume: 0.07 }; }));
    fx.animate([{ transform: 'scale(1) rotate(0deg)' }, { transform: 'scale(1.35) rotate(-12deg)' }, { transform: 'scale(1) rotate(0deg)' }], { duration: 300, easing: 'ease-out' });
    var count = rating * 3 + (rating === 5 ? 8 : 0);
    burst(fx, count, function (angle) {
      var speed = fx.random(160, 260 + rating * 40);
      return {
        x: fx.x, y: fx.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, ay: 300, drag: 3,
        size: fx.random(12, 18), rotation: fx.random(0, TAU), spin: fx.random(-4, 4),
        ttl: fx.random(0.6, 0.9), color: fx.pick([fx.colors[3], fx.colors[0], fx.colors[5]]), draw: drawStar
      };
    });
  });

  // Toast, tooltip, dialog (data-sfx-show): the element bounces in with a few sparkles.
  sfx.register('arrive', function (fx) {
    var rect = fx.el.getBoundingClientRect();
    fx.tone([{ freq: 880, duration: 0.05, wave: 'triangle', volume: 0.06 }, { freq: 1175, at: 0.05, duration: 0.07, wave: 'triangle', volume: 0.06 }]);
    fx.animate([
      { transform: 'translateY(12px) scale(0.96)', opacity: 0 },
      { transform: 'translateY(-4px) scale(1.02)', opacity: 1, offset: 0.6 },
      { transform: 'translateY(0) scale(1)', opacity: 1 }
    ], { duration: 320, easing: 'ease-out' });
    var count = Math.max(4, Math.min(10, Math.round(rect.width / 40)));
    for (var i = 0; i < count; i++) {
      fx.spawn({
        x: rect.left + rect.width * (i + 0.5) / count, y: rect.top,
        vx: fx.random(-40, 40), vy: fx.random(-200, -90), ay: 500,
        size: fx.random(7, 10), shape: fx.pick(['circle', 'tri', 'rect']), spin: fx.random(-8, 8),
        ttl: 0.55, color: fx.colors[i % fx.colors.length], outline: INK
      });
    }
  });

  // Comic shout: the element's data-sfx-text (default WOW!) in the engine's pixel
  // font, tilted, over a ring of rays. Needs engine 0.4.0 for fx.text.
  sfx.register('shout', function (fx) {
    var text = (fx.el.getAttribute && fx.el.getAttribute('data-sfx-text')) || 'WOW!';
    fx.tone([{ freq: 523, duration: 0.06 }, { freq: 784, at: 0.06, duration: 0.12 }]);
    fx.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12) rotate(-3deg)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
    var y = fx.y - 36;
    for (var i = 0; i < 10; i++) {
      fx.spawn({ x: fx.x, y: y, rotation: (i / 10) * Math.PI * 2, spin: 0.4, size: 9, grow: 20, ttl: 0.5, color: fx.colors[i % 2 ? 0 : 3], draw: drawRay });
    }
    if (fx.text) {
      fx.text(fx.x, y, text.slice(0, 14), { size: 4, color: fx.colors[3], outline: INK, outlineWidth: 3, rotation: -0.12, vy: -40, drag: 2, ttl: 1 });
    }
  });

  // Toast theme for stanzino-fx-toast.js: sticker tilt (skin class), one effect per moment.
  // Works in either load order: if the toast file is not in yet, wait for the DOM.
  function addToastTheme() {
    if (!sfx.toast || !sfx.toast.theme) return;
    sfx.toast.theme('memphis', {
      className: 'sfx-toast-memphis',
      effects: { show: 'arrive', ok: 'pop', error: 'zigzag' },
      spring: { stiffness: 520, damping: 22 }
    });
  }
  if (sfx.toast) addToastTheme();
  else if (root.document) root.document.addEventListener('DOMContentLoaded', addToastTheme);
})(globalThis);
