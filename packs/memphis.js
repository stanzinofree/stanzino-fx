/*! stanzino-fx pack: Memphis — MIT */
(function (root) {
  'use strict';
  var sfx = root.sfx;
  if (!sfx) {
    if (root.console) root.console.warn('[sfx] memphis pack loaded before stanzino-fx.js');
    return;
  }

  var TAU = Math.PI * 2;

  function burst(fx, count, build) {
    for (var i = 0; i < count; i++) {
      var angle = (i / count) * TAU + fx.random(-0.15, 0.15);
      fx.spawn(build(angle, i));
    }
  }

  function drawZigzag(c, p) {
    var step = p.size / 2;
    c.lineWidth = Math.max(2, p.size / 5);
    c.lineJoin = 'miter';
    c.beginPath();
    c.moveTo(-p.size * 1.5, 0);
    for (var i = 1; i <= 6; i++) c.lineTo(-p.size * 1.5 + i * step, i % 2 ? -step / 2 : step / 2);
    c.stroke();
  }

  function drawRay(c, p) {
    c.fillRect(p.size, -p.size / 6, p.size * 3, p.size / 3);
  }

  sfx.register('confetti', function (fx) {
    fx.tone([{ freq: 523, duration: 0.07, wave: 'triangle' }, { freq: 659, at: 0.06, duration: 0.07, wave: 'triangle' }, { freq: 784, at: 0.12, duration: 0.12, wave: 'triangle' }]);
    fx.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(1.1, 0.9)' },
      { transform: 'scale(1)' }
    ], { duration: 260, easing: 'ease-out' });
    for (var i = 0; i < 48; i++) {
      var angle = -Math.PI / 2 + fx.random(-0.9, 0.9);
      var speed = fx.random(320, 720);
      fx.spawn({
        x: fx.x, y: fx.y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        ay: 1100, drag: 1.6,
        size: fx.random(6, 11), shape: fx.pick(['strip', 'rect', 'tri', 'circle']),
        rotation: fx.random(0, TAU), spin: fx.random(-12, 12),
        ttl: fx.random(1.1, 1.7), color: fx.pick(fx.colors)
      });
    }
  });

  sfx.register('zigzag', function (fx) {
    fx.tone([{ freq: 900, to: 300, duration: 0.18, wave: 'sawtooth', volume: 0.06 }]);
    burst(fx, 8, function (angle, i) {
      return {
        x: fx.x, y: fx.y,
        vx: Math.cos(angle) * 260, vy: Math.sin(angle) * 260,
        drag: 3, size: 12, rotation: angle, spin: fx.random(-2, 2),
        ttl: 0.7, color: fx.colors[i % fx.colors.length], draw: drawZigzag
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
    fx.spawn({ x: fx.x, y: fx.y, size: 10, grow: 220, shape: 'ring', lineWidth: 4, ttl: 0.4, color: fx.colors[0] });
    burst(fx, 12, function (angle, i) {
      return {
        x: fx.x, y: fx.y,
        vx: Math.cos(angle) * 340, vy: Math.sin(angle) * 340,
        drag: 4, size: 7, grow: -10, shape: 'circle',
        ttl: 0.5, color: fx.colors[(i % (fx.colors.length - 1)) + 1]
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
    fx.spawn({ x: fx.x, y: fx.y, size: 16, grow: 160, shape: 'ring', lineWidth: 3, ttl: 0.3, color: fx.colors[4] });
    burst(fx, 14, function (angle) {
      var speed = fx.random(380, 560);
      return {
        x: fx.x, y: fx.y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        drag: 6, size: fx.random(5, 9), shape: fx.pick(['tri', 'rect']),
        rotation: angle, spin: fx.random(-8, 8), ttl: 0.45, color: fx.pick(fx.colors)
      };
    });
  });

  sfx.register('sun-burst', function (fx) {
    fx.tone([{ freq: 330, to: 1320, duration: 0.35, wave: 'triangle', volume: 0.08 }]);
    var spin = fx.random(-1, 1);
    burst(fx, 16, function (angle, i) {
      return {
        x: fx.x, y: fx.y, size: 8, grow: 40,
        rotation: angle, spin: spin, ttl: 0.75,
        color: i % 2 ? fx.colors[3] : fx.colors[5], draw: drawRay
      };
    });
    fx.spawn({ x: fx.x, y: fx.y, size: 18, grow: 30, shape: 'circle', ttl: 0.5, color: fx.colors[3] });
  });
})(globalThis);
