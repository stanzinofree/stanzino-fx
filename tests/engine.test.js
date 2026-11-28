'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const ENGINE = fs.readFileSync(path.join(ROOT, 'stanzino-fx.js'), 'utf8');
const MEMPHIS = fs.readFileSync(path.join(ROOT, 'packs/memphis.js'), 'utf8');
const MEMPHIS_EFFECTS = ['confetti', 'zigzag', 'pop', 'stamp', 'sun-burst', 'undo', 'close', 'delete', 'slide', 'fling', 'check', 'toggle', 'pick', 'finish', 'star', 'arrive', 'shout'];

function makeElement(tag) {
  return {
    tagName: tag,
    style: {},
    attrs: {},
    animations: [],
    parentNode: null,
    setAttribute(key, value) { this.attrs[key] = String(value); },
    getAttribute(key) { return key in this.attrs ? this.attrs[key] : null; },
    hasAttribute(key) { return key in this.attrs; },
    removeAttribute(key) { delete this.attrs[key]; },
    getContext() { this.context2d = this.context2d || fake2d(); return this.context2d; },
    animate(keyframes, options) { this.animations.push({ keyframes, options }); return {}; },
    getBoundingClientRect() { return { left: 10, top: 20, width: 100, height: 40, right: 110, bottom: 60 }; },
    closest(selector) { return selector === '[data-sfx]' && 'data-sfx' in this.attrs ? this : null; }
  };
}

// 2D context stub: every method is a no-op, properties are writable.
function fake2d() {
  const calls = [];
  return new Proxy({ calls }, {
    get: (target, key) => (key in target ? target[key] : (...args) => calls.push([key, ...args]))
  });
}

function makeEnv({ reduced = false, cssColors = {}, withAudio = true } = {}) {
  const frames = [];
  const listeners = {};
  const warnings = [];
  const body = {
    children: [],
    appendChild(node) { node.parentNode = body; this.children.push(node); },
    removeChild(node) { this.children.splice(this.children.indexOf(node), 1); node.parentNode = null; }
  };
  const sandbox = {
    document: {
      body,
      documentElement: {},
      createElement: makeElement,
      addEventListener(type, fn) { listeners[type] = fn; }
    },
    innerWidth: 800,
    innerHeight: 600,
    devicePixelRatio: 2,
    console: { warn: (msg) => warnings.push(msg), error: (...args) => warnings.push(args.join(' ')) },
    matchMedia: () => ({ matches: reduced }),
    getComputedStyle: () => ({ getPropertyValue: (name) => cssColors[name] || '' }),
    requestAnimationFrame(fn) { frames.push(fn); return frames.length; },
    addEventListener() {},
    removeEventListener() {}
  };
  const audio = { created: 0, oscillators: [], gains: [] };
  if (withAudio) {
    sandbox.AudioContext = function () {
      audio.created++;
      const param = () => ({ calls: [], setValueAtTime(v, t) { this.calls.push(['set', v, t]); }, exponentialRampToValueAtTime(v, t) { this.calls.push(['ramp', v, t]); } });
      return {
        state: 'running', currentTime: 10, destination: {},
        createOscillator() { const o = { frequency: param(), connect() {}, start(t) { o.started = t; }, stop(t) { o.stopped = t; } }; audio.oscillators.push(o); return o; },
        createGain() { const g = { gain: param(), connect() {} }; audio.gains.push(g); return g; }
      };
    };
  }
  const observed = {};
  sandbox.MutationObserver = function (callback) {
    observed.callback = callback;
    this.observe = (node, options) => { observed.options = options; };
  };
  vm.createContext(sandbox);
  vm.runInContext(ENGINE, sandbox);

  let now = 0;
  function runFrames(count, ms = 16) {
    for (let i = 0; i < count && frames.length; i++) {
      now += ms;
      frames.shift()(now);
    }
  }
  function loadMemphis() { vm.runInContext(MEMPHIS, sandbox); }
  return { sfx: sandbox.sfx, body, listeners, warnings, runFrames, loadMemphis, audio, observed };
}

test('register validates its arguments', () => {
  const { sfx } = makeEnv();
  assert.throws(() => sfx.register('', () => {}), { name: 'TypeError' });
  assert.throws(() => sfx.register('x', 'nope'), { name: 'TypeError' });
  sfx.register('x', () => {});
  assert.equal(sfx.has('x'), true);
});

test('emit with unknown effect returns false and warns', () => {
  const { sfx, body, warnings } = makeEnv();
  assert.equal(sfx.emit(makeElement('button'), 'missing'), false);
  assert.equal(body.children.length, 0);
  assert.match(warnings[0], /unknown effect: missing/);
});

test('emit passes center origin and fallback colors, canvas lives only while busy', () => {
  const { sfx, body, runFrames } = makeEnv();
  let seen;
  sfx.register('dot', (fx) => { seen = fx; fx.spawn({ x: fx.x, y: fx.y, ttl: 0.1 }); });

  assert.equal(sfx.emit(makeElement('button'), 'dot'), true);
  assert.equal(seen.x, 60);
  assert.equal(seen.y, 40);
  assert.equal(seen.colors.length, 6);
  assert.equal(seen.colors[0], '#FF2E93');

  const canvas = body.children[0];
  assert.equal(canvas.tagName, 'canvas');
  assert.equal(canvas.width, 1600, 'canvas scaled by devicePixelRatio');
  assert.equal(canvas.style.pointerEvents, 'none');
  assert.equal(canvas.attrs['aria-hidden'], 'true');

  runFrames(20);
  assert.deepEqual({ ...sfx.stats() }, { particles: 0, canvas: false });
  assert.equal(body.children.length, 0);
});

test('CSS custom properties override palette', () => {
  const { sfx } = makeEnv({ cssColors: { '--sfx-1': ' #123456 ' } });
  let colors;
  sfx.register('c', (fx) => { colors = fx.colors; });
  sfx.emit(makeElement('button'), 'c');
  assert.equal(colors[0], '#123456');
  assert.equal(colors[1], '#B6FF1A');
});

test('particle count is capped', () => {
  const { sfx } = makeEnv();
  sfx.register('flood', (fx) => { for (let i = 0; i < 1000; i++) fx.spawn({}); });
  sfx.emit(makeElement('button'), 'flood');
  assert.equal(sfx.stats().particles, 400);
});

test('a throwing effect does not break the others', () => {
  const { sfx, warnings } = makeEnv();
  let ran = false;
  sfx.register('bad', () => { throw new Error('boom'); });
  sfx.register('good', () => { ran = true; });
  assert.equal(sfx.emit(makeElement('button'), 'bad good'), true);
  assert.equal(ran, true);
  assert.match(warnings[0], /effect failed/);
});

test('reduced motion skips effects and only nods opacity', () => {
  const { sfx, body } = makeEnv({ reduced: true });
  let called = false;
  sfx.register('dot', () => { called = true; });
  const el = makeElement('button');
  assert.equal(sfx.emit(el, 'dot'), true);
  assert.equal(called, false);
  assert.equal(body.children.length, 0);
  assert.equal(el.animations.length, 1);
  assert.equal(el.animations[0].keyframes[1].opacity, 0.6);
});

test('delegated click uses pointer, keyboard uses center, disabled is ignored', () => {
  const { sfx, listeners } = makeEnv();
  const origins = [];
  sfx.register('dot', (fx) => origins.push([fx.x, fx.y]));

  const el = makeElement('button');
  el.setAttribute('data-sfx', 'dot');
  listeners.click({ target: el, detail: 1, clientX: 5, clientY: 7 });
  listeners.click({ target: el, detail: 0, clientX: 0, clientY: 0 });
  assert.deepEqual(origins, [[5, 7], [60, 40]]);

  el.disabled = true;
  listeners.click({ target: el, detail: 1, clientX: 1, clientY: 1 });
  el.disabled = false;
  el.setAttribute('aria-disabled', 'true');
  listeners.click({ target: el, detail: 1, clientX: 1, clientY: 1 });
  listeners.click({ target: makeElement('div'), detail: 1, clientX: 1, clientY: 1 });
  assert.equal(origins.length, 2);
});

test('memphis pack registers and runs every effect', () => {
  const { sfx, runFrames, warnings, loadMemphis } = makeEnv();
  loadMemphis();
  for (const name of MEMPHIS_EFFECTS) {
    assert.equal(sfx.has(name), true, name);
    assert.equal(sfx.emit(makeElement('button'), name), true, name);
  }
  assert.ok(sfx.stats().particles > 0);
  runFrames(200);
  assert.equal(sfx.stats().particles, 0);
  assert.deepEqual(warnings, []);
});

test('sound is off by default and creates no AudioContext', () => {
  const { sfx, audio, loadMemphis } = makeEnv();
  loadMemphis();
  assert.equal(sfx.sound(), false);
  sfx.emit(makeElement('button'), 'confetti pop stamp');
  assert.equal(audio.created, 0);
});

test('sound on plays scheduled tones with master volume', () => {
  const { sfx, audio } = makeEnv();
  let played;
  sfx.register('beep', (fx) => {
    played = fx.tone([{ freq: 440, duration: 0.1, volume: 0.2 }, { freq: 880, to: 440, at: 0.1, duration: 0.2 }]);
  });
  assert.equal(sfx.sound(true, 0.5), true);
  sfx.emit(makeElement('button'), 'beep');
  assert.equal(played, true);
  assert.equal(audio.created, 1);
  assert.equal(audio.oscillators.length, 2);
  assert.deepEqual(audio.gains[0].gain.calls[0], ['set', 0.1, 10]);
  assert.equal(audio.oscillators[1].started, 10.1);
  assert.deepEqual(audio.oscillators[1].frequency.calls[1], ['ramp', 440, 10.1 + 0.2]);

  sfx.sound(false);
  sfx.emit(makeElement('button'), 'beep');
  assert.equal(played, false);
  assert.equal(audio.oscillators.length, 2);
});

test('tone is a silent no-op without Web Audio', () => {
  const { sfx } = makeEnv({ withAudio: false });
  let played;
  sfx.register('beep', (fx) => { played = fx.tone([{ freq: 440 }]); });
  sfx.sound(true);
  assert.equal(sfx.emit(makeElement('button'), 'beep'), true);
  assert.equal(played, false);
});

test('reduced motion with sound on: tones play, no particles or element motion', () => {
  const { sfx, body, audio, loadMemphis } = makeEnv({ reduced: true });
  loadMemphis();
  sfx.sound(true);
  const el = makeElement('button');
  assert.equal(sfx.emit(el, 'confetti pop'), true);
  assert.ok(audio.oscillators.length > 0, 'tones played');
  assert.equal(sfx.stats().particles, 0);
  assert.equal(body.children.length, 0);
  assert.equal(el.animations.length, 1, 'only the opacity nod');
  assert.equal(el.animations[0].keyframes[1].opacity, 0.6);
});

test('pack palette is the fallback, CSS custom properties still win', () => {
  const { sfx } = makeEnv({ cssColors: { '--sfx-2': '#ABCDEF' } });
  let colors;
  sfx.register('gold', (fx) => { colors = fx.colors; }, { colors: ['#111111', '#222222', '#333333'] });
  sfx.emit(makeElement('button'), 'gold');
  assert.deepEqual([...colors], ['#111111', '#ABCDEF', '#333333', '#111111', '#222222', '#333333']);
});

test('particles stay at full strength, then fade and shrink in the tail', () => {
  const { sfx, runFrames } = makeEnv();
  const seen = [];
  sfx.register('probe', (fx) => fx.spawn({ ttl: 1, draw: (c, p) => seen.push([p.age, c.globalAlpha]) }));
  sfx.emit(makeElement('button'), 'probe');
  runFrames(80, 16);
  const early = seen.filter(([age]) => age < 0.65);
  const late = seen.filter(([age]) => age > 0.9);
  assert.ok(early.length && early.every(([, alpha]) => alpha === 1), 'opaque before 70% of life');
  assert.ok(late.length && late.every(([, alpha]) => alpha < 0.4), 'fading near the end');
});

test('outline strokes built-in shapes in the outline colour', () => {
  const { sfx, body, runFrames } = makeEnv();
  sfx.register('ink', (fx) => fx.spawn({ shape: 'tri', outline: '#1B1033', outlineWidth: 3, ttl: 1 }));
  sfx.emit(makeElement('button'), 'ink');
  const context = body.children[0].context2d;
  runFrames(1);
  const names = context.calls.map((call) => call[0]);
  assert.ok(names.includes('fill') && names.includes('stroke'));
  assert.equal(context.strokeStyle, '#1B1033');
  assert.equal(context.lineWidth, 3);
});

test('flip squashes the vertical axis over time', () => {
  const { sfx, body, runFrames } = makeEnv();
  sfx.register('flake', (fx) => fx.spawn({ flip: Math.PI, ttl: 2 }));
  sfx.emit(makeElement('button'), 'flake');
  const context = body.children[0].context2d;
  runFrames(30, 16);
  const scales = context.calls.filter((call) => call[0] === 'scale').map((call) => call[2]);
  assert.ok(Math.min(...scales) < 0.9, 'vertical scale shrinks as it turns');
});

test('reduceMotion overrides the OS setting until reset to null', () => {
  const { sfx } = makeEnv({ reduced: false });
  let runs = 0;
  sfx.register('probe', (fx) => { if (!fx.reduced) runs++; });
  assert.equal(sfx.reduceMotion(), false);
  assert.equal(sfx.reduceMotion(true), true);
  sfx.emit(makeElement('button'), 'probe');
  assert.equal(runs, 0, 'forced reduced: effect skipped (sound off)');
  assert.equal(sfx.reduceMotion(null), false);
  sfx.emit(makeElement('button'), 'probe');
  assert.equal(runs, 1);
});

function makeRange(attrs) {
  const el = makeElement('input');
  Object.assign(el, { type: 'range', min: '0', max: '100', value: '0' });
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

test('range input: effect starts at the thumb and is throttled', () => {
  const { sfx, listeners } = makeEnv();
  const seen = [];
  sfx.register('spark', (fx) => seen.push({ x: fx.x, y: fx.y, value: fx.value }));
  const el = makeRange({ 'data-sfx-input': 'spark' });
  // rect: left 10, width 100, top 20, height 40 -> thumb track from 18 to 102
  el.value = '50';
  listeners.input({ target: el, timeStamp: 1000 });
  el.value = '60';
  listeners.input({ target: el, timeStamp: 1020 }); // throttled
  el.value = '100';
  listeners.input({ target: el, timeStamp: 1100 });
  assert.deepEqual(seen, [{ x: 60, y: 40, value: 0.5 }, { x: 102, y: 40, value: 1 }]);
});

test('range release: speed only when the thumb was still moving', () => {
  const { sfx, listeners } = makeEnv();
  const speeds = [];
  sfx.register('fling', (fx) => speeds.push(fx.speed));
  const el = makeRange({ 'data-sfx-change': 'fling' });
  for (const [value, time] of [[0, 1000], [20, 1016], [40, 1032], [60, 1048]]) {
    el.value = String(value);
    listeners.input({ target: el, timeStamp: time });
  }
  listeners.change({ target: el, timeStamp: 1060 });
  listeners.change({ target: el, timeStamp: 1400 });
  assert.ok(speeds[0] > 5, `fast release reports speed, got ${speeds[0]}`);
  assert.equal(speeds[1], 0, 'release after a pause is not a fling');
});

test('checkbox change passes checked state; disabled controls stay quiet', () => {
  const { sfx, listeners } = makeEnv();
  const values = [];
  sfx.register('tick', (fx) => values.push(fx.value));
  const box = makeElement('input');
  Object.assign(box, { type: 'checkbox', checked: true });
  box.setAttribute('data-sfx-change', 'tick');
  listeners.change({ target: box, timeStamp: 1 });
  box.checked = false;
  listeners.change({ target: box, timeStamp: 2 });
  box.disabled = true;
  listeners.change({ target: box, timeStamp: 3 });
  assert.deepEqual(values, [true, false]);
});

test('styled thumbs: --sfx-thumb-size moves the origin', () => {
  const { sfx, listeners } = makeEnv({ cssColors: { '--sfx-thumb-size': '24px' } });
  let x;
  sfx.register('spark', (fx) => { x = fx.x; });
  const el = makeRange({ 'data-sfx-input': 'spark' });
  el.value = '0';
  listeners.input({ target: el, timeStamp: 1 });
  assert.equal(x, 22); // left 10 + half thumb 12
});

test('memphis fling: a fast release bursts, a still one only settles', () => {
  const { sfx, loadMemphis } = makeEnv();
  loadMemphis();
  sfx.emit(makeElement('input'), 'fling', null, { speed: 0 });
  const settle = sfx.stats().particles;
  sfx.emit(makeElement('input'), 'fling', null, { speed: 8 });
  assert.equal(settle, 1, 'still release: one settle ring');
  assert.ok(sfx.stats().particles - settle >= 20, 'fast release: a burst');
});

test('a keyboard step after a fling does not inherit the old speed', () => {
  const { sfx, listeners } = makeEnv();
  const speeds = [];
  sfx.register('fling', (fx) => speeds.push(fx.speed));
  const el = makeRange({ 'data-sfx-change': 'fling' });
  for (const [value, time] of [[0, 1000], [30, 1016], [60, 1032], [90, 1048]]) {
    el.value = String(value);
    listeners.input({ target: el, timeStamp: time });
  }
  el.value = '89';
  listeners.input({ target: el, timeStamp: 3000 });
  listeners.change({ target: el, timeStamp: 3000 });
  assert.ok(Math.abs(speeds[0]) < 0.1, `keyboard step is slow, got ${speeds[0]}`);
});

test('memphis check and toggle react to the new state', () => {
  const { sfx, loadMemphis } = makeEnv();
  loadMemphis();
  sfx.emit(makeElement('input'), 'check', null, { value: true });
  const checked = sfx.stats().particles;
  const { sfx: sfx2, loadMemphis: load2 } = makeEnv();
  load2();
  sfx2.emit(makeElement('input'), 'check', null, { value: false });
  assert.ok(checked > sfx2.stats().particles, 'checking celebrates more than unchecking');

  const { sfx: sfx3, loadMemphis: load3 } = makeEnv();
  load3();
  sfx3.emit(makeElement('input'), 'toggle', null, { value: false });
  assert.equal(sfx3.stats().particles, 1, 'switching off: a single collapsing ring');
});

test('progress fires data-sfx-complete once per completion, at the bar end', () => {
  const { sfx, observed } = makeEnv();
  const seen = [];
  sfx.register('done', (fx) => seen.push([fx.x, fx.y]));
  const bar = makeElement('progress');
  bar.setAttribute('data-sfx-complete', 'done');
  bar.setAttribute('max', '100');
  const step = (value) => { bar.setAttribute('value', String(value)); observed.callback([{ target: bar, attributeName: 'value' }]); };
  step(50); step(100); step(100); step(20); step(100);
  assert.equal(seen.length, 2, 'fires on reaching max, again only after dropping below');
  assert.deepEqual(seen[0], [98, 40]); // right edge 110 - 12, vertical centre
  assert.deepEqual([...observed.options.attributeFilter], ['value', 'aria-valuenow', 'hidden', 'open', 'data-sfx-ambient']);
});

test('role=progressbar uses aria-valuenow over aria-valuemax (default 100)', () => {
  const { sfx, observed } = makeEnv();
  let fired = 0;
  sfx.register('done', () => fired++);
  const bar = makeElement('div');
  bar.setAttribute('data-sfx-complete', 'done');
  bar.setAttribute('aria-valuenow', '100');
  observed.callback([{ target: bar, attributeName: 'aria-valuenow' }]);
  assert.equal(fired, 1);
});

test('data-sfx-show fires when hidden is removed or open is set, not the reverse', () => {
  const { sfx, observed, listeners } = makeEnv();
  let fired = 0;
  sfx.register('arrive', () => fired++);
  const toast = makeElement('div');
  toast.setAttribute('data-sfx-show', 'arrive');
  observed.callback([{ target: toast, attributeName: 'hidden', oldValue: '' }]); // hidden removed
  toast.setAttribute('hidden', '');
  observed.callback([{ target: toast, attributeName: 'hidden', oldValue: null }]); // hidden added
  const dialog = makeElement('dialog');
  dialog.setAttribute('data-sfx-show', 'arrive');
  dialog.setAttribute('open', '');
  observed.callback([{ target: dialog, attributeName: 'open', oldValue: null }]);
  assert.equal(fired, 2);
});

test('popover open fires data-sfx-show; other toggles are ignored', () => {
  const { sfx, listeners } = makeEnv();
  let fired = 0;
  sfx.register('arrive', () => fired++);
  const tip = makeElement('div');
  tip.setAttribute('popover', 'hint');
  tip.setAttribute('data-sfx-show', 'arrive');
  listeners.toggle({ target: tip, newState: 'open' });
  listeners.toggle({ target: tip, newState: 'closed' });
  const details = makeElement('details');
  details.setAttribute('data-sfx-show', 'arrive');
  listeners.toggle({ target: details, newState: 'open' }); // handled by the open attribute instead
  assert.equal(fired, 1);
});

test('memphis star scales with the rating value', () => {
  const counts = [1, 5].map((value) => {
    const { sfx, loadMemphis } = makeEnv();
    loadMemphis();
    const el = makeElement('input');
    el.value = String(value);
    sfx.emit(el, 'star');
    return sfx.stats().particles;
  });
  assert.deepEqual(counts, [3, 23]);
});

test('ambient: re-runs on the frame loop, silent, stops with null', () => {
  const { sfx, body, runFrames, audio } = makeEnv();
  sfx.sound(true);
  let runs = 0;
  let seen = null;
  sfx.register('drift', (fx) => {
    runs++;
    seen = fx;
    fx.tone([{ freq: 440 }]);
    fx.spawn({ x: fx.random(0, 800), y: 0, vy: 50, ttl: 0.1 });
  });
  assert.equal(sfx.ambient('drift', 0.4), 'drift');
  runFrames(60); // ~1 s: one run every 0.2 s
  assert.ok(runs >= 4 && runs <= 6, 'runs ' + runs);
  assert.equal(seen.value, 0.4);
  assert.equal(audio.oscillators.length, 0, 'ambient is silent');
  assert.equal(body.children.length, 1);
  assert.equal(sfx.ambient(null), null);
  runFrames(30);
  assert.deepEqual({ ...sfx.stats() }, { particles: 0, canvas: false });
});

test('ambient: waits for an unknown effect, skips under reduced motion, keeps half the budget', () => {
  const { sfx, runFrames } = makeEnv();
  sfx.ambient('later');
  runFrames(20);
  let runs = 0;
  sfx.register('later', (fx) => { runs++; for (let i = 0; i < 300; i++) fx.spawn({ ttl: 100 }); });
  runFrames(20);
  assert.ok(runs >= 1);
  assert.equal(sfx.stats().particles, 300, 'one run may fill, the next waits');
  const before = runs;
  runFrames(30);
  assert.equal(runs, before, 'over half the budget: no new runs');
  sfx.reduceMotion(true);
  sfx.register('later', () => { runs++; });
  sfx.ambient('later');
  runFrames(30);
  assert.equal(runs, before);
});

test('ambient: stopping one that never spawned ends the loop cleanly', () => {
  const { sfx, runFrames, warnings } = makeEnv();
  sfx.register('none', () => {});
  sfx.ambient('none');
  runFrames(5);
  sfx.ambient(null);
  runFrames(5);
  assert.deepEqual({ ...sfx.stats() }, { particles: 0, canvas: false });
  assert.deepEqual(warnings, []);
});

test('ambient: data-sfx-ambient attribute starts and stops it', () => {
  const { sfx, observed } = makeEnv();
  assert.ok(observed.options.attributeFilter.includes('data-sfx-ambient'));
  const host = makeElement('body');
  host.setAttribute('data-sfx-ambient', 'snow');
  host.setAttribute('data-sfx-density', '0.25');
  observed.callback([{ target: host, attributeName: 'data-sfx-ambient', oldValue: null }]);
  assert.equal(sfx.ambient(), 'snow');
  host.removeAttribute('data-sfx-ambient');
  observed.callback([{ target: host, attributeName: 'data-sfx-ambient', oldValue: 'snow' }]);
  assert.equal(sfx.ambient(), null);
});

test('fx.text spawns pixel-font labels: same glyphs everywhere, outline then fill', () => {
  const { sfx, body, runFrames } = makeEnv();
  let api = null;
  sfx.register('label', (fx) => { api = fx; fx.text(100, 50, 'Hi!', { size: 2, color: '#fff' }); });
  sfx.emit(makeElement('button'), 'label');
  assert.equal(sfx.stats().particles, 1);
  assert.ok(sfx.glyphs.includes('A') && sfx.glyphs.includes('?'));
  runFrames(1);
  const calls = body.children[0].context2d.calls;
  // H = 17 lit cells, I = 15, ! = 6: 38 cells, traced twice (outline, fill), one fill each.
  const rects = calls.filter((c) => c[0] === 'rect');
  assert.equal(rects.length, 76);
  assert.ok(rects.slice(38).every((c) => c[3] === 2 && c[4] === 2), 'fill cells are size x size');
  assert.equal(calls.filter((c) => c[0] === 'fill').length, 2);
  assert.equal(typeof api.text, 'function');
});

test('fx.text maps lowercase and unknown characters, and is a no-op under reduced motion', () => {
  const draw = (text) => {
    const { sfx, body, runFrames } = makeEnv();
    sfx.register('label', (fx) => fx.text(0, 0, text, { outline: null }));
    sfx.emit(makeElement('button'), 'label');
    runFrames(1);
    return body.children[0].context2d.calls.filter((c) => c[0] === 'rect').length;
  };
  assert.equal(draw('abc'), draw('ABC'));
  assert.equal(draw('é'), draw('?'));
  assert.equal(draw(' '), 0);
  const { sfx } = makeEnv();
  sfx.reduceMotion(true);
  sfx.sound(true);
  let returned;
  sfx.register('label', (fx) => { returned = fx.text(0, 0, 'X'); });
  sfx.emit(makeElement('button'), 'label');
  assert.equal(returned, null);
  assert.equal(sfx.stats().particles, 0);
});
