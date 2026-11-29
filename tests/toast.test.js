'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const ENGINE = fs.readFileSync(path.join(ROOT, 'stanzino-fx.js'), 'utf8');
const TOAST = fs.readFileSync(path.join(ROOT, 'stanzino-fx-toast.js'), 'utf8');
const MEMPHIS = fs.readFileSync(path.join(ROOT, 'packs/memphis.js'), 'utf8');

// Minimal DOM: a tree with listeners, enough for the toast file.
function makeNode(doc, tag) {
  const node = {
    tagName: tag, style: {}, attrs: {}, children: [], parentNode: null, listeners: {},
    className: '', textContent: '', offsetHeight: 40, ownerDocument: doc,
    setAttribute(key, value) { this.attrs[key] = String(value); },
    getAttribute(key) { return key in this.attrs ? this.attrs[key] : null; },
    hasAttribute(key) { return key in this.attrs; },
    removeAttribute(key) { delete this.attrs[key]; },
    appendChild(child) { return this.insertBefore(child, null); },
    insertBefore(child, ref) {
      if (child.parentNode) child.parentNode.removeChild(child);
      const at = ref ? this.children.indexOf(ref) : -1;
      if (at < 0) this.children.push(child); else this.children.splice(at, 0, child);
      child.parentNode = this;
      return child;
    },
    removeChild(child) { this.children.splice(this.children.indexOf(child), 1); child.parentNode = null; return child; },
    contains(other) { for (let n = other; n; n = n.parentNode) if (n === this) return true; return false; },
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
    removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); },
    dispatch(type, event = {}) {
      for (let n = this; n; n = n.parentNode) (n.listeners[type] || []).slice().forEach((fn) => fn({ type, target: this, ...event }));
    },
    click() { this.dispatch('click', { detail: 1 }); },
    focus() { doc.activeElement = this; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 300, height: 40, right: 300, bottom: 40 }; },
    animate() { return {}; },
    closest() { return null; }
  };
  return node;
}

function makeEnv({ reduced = false } = {}) {
  const frames = [];
  const timers = [];
  let clock = 0;
  const warnings = [];
  const doc = { readyState: 'complete', visibilityState: 'visible', activeElement: null, listeners: {} };
  doc.createElement = (tag) => makeNode(doc, tag);
  doc.body = makeNode(doc, 'body');
  doc.documentElement = makeNode(doc, 'html');
  doc.addEventListener = (type, fn) => { (doc.listeners[type] = doc.listeners[type] || []).push(fn); };
  doc.removeEventListener = (type, fn) => { doc.listeners[type] = (doc.listeners[type] || []).filter((f) => f !== fn); };
  doc.querySelector = (selector) => (selector === 'dialog[open]' ? doc.openDialog || null : null);
  const sandbox = {
    document: doc,
    location: { href: 'https://example.test/page' },
    URL,
    Promise,
    Date: { now: () => clock },
    innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
    console: { warn: (m) => warnings.push(m), error: (...a) => warnings.push(a.join(' ')) },
    matchMedia: () => ({ matches: reduced }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    requestAnimationFrame(fn) { frames.push(fn); return frames.length; },
    setTimeout(fn, ms) { const id = timers.length + 1; timers.push({ id, fn, at: clock + ms }); return id; },
    clearTimeout(id) { const t = timers.find((x) => x.id === id); if (t) t.cleared = true; },
    addEventListener() {}, removeEventListener() {}
  };
  vm.createContext(sandbox);
  vm.runInContext(ENGINE, sandbox);
  vm.runInContext(TOAST, sandbox);

  let frameTime = 0;
  function runFrames(count = 300) {
    for (let i = 0; i < count && frames.length; i++) { frameTime += 16; frames.shift()(frameTime); }
  }
  function advance(ms) {
    const end = clock + ms;
    for (;;) {
      const due = timers.filter((t) => !t.cleared && !t.done && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      clock = due.at;
      due.done = true;
      due.fn();
    }
    clock = end;
  }
  const stackOf = () => doc.body.children.find((n) => /sfx-toasts/.test(n.className)) || null;
  const announcer = (role) => doc.body.children.find((n) => n.attrs.role === role);
  const key = (k, extra = {}) => (doc.listeners.keydown || []).forEach((fn) => fn({ key: k, defaultPrevented: false, ...extra }));
  return { sfx: sandbox.sfx, doc, warnings, runFrames, advance, stackOf, announcer, key, sandbox, load: (src) => vm.runInContext(src, sandbox) };
}

const textOf = (toastEl) => toastEl.children.find((c) => c.className === 'sfx-toast-text').textContent;

test('needs the engine first and adds no global', () => {
  const sandbox = { console: { warn: (m) => { sandbox.warned = m; } } };
  vm.createContext(sandbox);
  vm.runInContext(TOAST, sandbox);
  assert.match(sandbox.warned, /needs stanzino-fx.js/);
  const env = makeEnv();
  assert.equal(typeof env.sfx.toast, 'function');
  assert.equal(typeof env.sfx.toast.promise, 'function');
});

test('renders text as text, builds region and announces after a beat', () => {
  const { sfx, stackOf, announcer, advance } = makeEnv();
  sfx.toast('<img src=x onerror=alert(1)>', { tone: 'ok' });
  const stack = stackOf();
  assert.equal(stack.attrs.role, 'region');
  assert.equal(stack.attrs['aria-label'], 'Notifications');
  const el = stack.children[0];
  assert.match(el.className, /sfx-toast sfx-toast-ok/);
  assert.equal(textOf(el), '<img src=x onerror=alert(1)>');
  assert.equal(el.children.length, 2, 'only text span and close button, no parsed markup');
  assert.equal(announcer('status').textContent, '');
  advance(60);
  assert.equal(announcer('status').textContent, '<img src=x onerror=alert(1)>');
  assert.equal(announcer('status').attrs['aria-live'], 'polite');
});

test('errors go to the assertive region and stay until closed', () => {
  const { sfx, stackOf, announcer, advance } = makeEnv();
  sfx.toast('Disco pieno', { tone: 'error' });
  advance(60);
  assert.equal(announcer('alert').textContent, 'Disco pieno');
  advance(60000);
  assert.equal(sfx.toast.count(), 1);
  stackOf().children[0].children.find((c) => c.className === 'sfx-toast-close').click();
  assert.equal(sfx.toast.count(), 0);
});

test('auto dismiss, then cleanup of nodes and document listeners', () => {
  const { sfx, doc, advance, runFrames } = makeEnv();
  sfx.toast('Salvato');
  advance(3999);
  assert.equal(sfx.toast.count(), 1);
  advance(1);
  assert.equal(sfx.toast.count(), 0);
  runFrames();
  assert.equal(doc.body.children.length, 0, 'stack and announcers removed');
  assert.equal(doc.listeners.keydown.length, 0);
  assert.equal(doc.listeners.visibilitychange.length, 0);
});

test('hover, focus and a hidden tab pause the countdown, which resumes where it was', () => {
  const { sfx, doc, stackOf, advance } = makeEnv();
  sfx.toast('Ciao', { duration: 1000 });
  const el = stackOf().children[0];
  advance(600);
  el.dispatch('pointerover');
  advance(5000);
  assert.equal(sfx.toast.count(), 1);
  el.dispatch('pointerout', { relatedTarget: null });
  advance(399);
  assert.equal(sfx.toast.count(), 1);
  advance(1);
  assert.equal(sfx.toast.count(), 0);

  sfx.toast('Tab', { duration: 1000 });
  doc.visibilityState = 'hidden';
  doc.listeners.visibilitychange.forEach((fn) => fn());
  advance(5000);
  assert.equal(sfx.toast.count(), 1);
  doc.visibilityState = 'visible';
  doc.listeners.visibilitychange.forEach((fn) => fn());
  advance(1000);
  assert.equal(sfx.toast.count(), 0);
});

test('Escape closes the newest, but not when handled or a dialog is open', () => {
  const { sfx, doc, key, stackOf, runFrames } = makeEnv();
  sfx.toast('uno', { tone: 'error' });
  sfx.toast('due', { tone: 'error' });
  key('Escape', { defaultPrevented: true });
  assert.equal(sfx.toast.count(), 2);
  doc.openDialog = {};
  key('Escape');
  assert.equal(sfx.toast.count(), 2);
  doc.openDialog = null;
  key('Escape');
  assert.equal(sfx.toast.count(), 1);
  runFrames();
  assert.deepEqual(stackOf().children.map(textOf), ['uno']);
});

test('max closes the oldest non-persistent toast first', () => {
  const { sfx, stackOf } = makeEnv();
  sfx.toast.config({ max: 2 });
  const persistent = sfx.toast('errore', { tone: 'error' });
  sfx.toast('a');
  sfx.toast('b');
  assert.equal(sfx.toast.count(), 2);
  persistent.dismiss();
  assert.equal(sfx.toast.count(), 1, 'the error survived the cap, "a" did not');
  assert.ok(stackOf());
});

test('action links accept http(s) and refuse script URLs', () => {
  const { sfx, stackOf, warnings } = makeEnv();
  sfx.toast('x', { action: { label: 'Apri', href: 'javascript:alert(1)' } });
  assert.equal(stackOf().children[0].children.some((c) => c.className === 'sfx-toast-action'), false);
  assert.match(warnings.join(), /unsafe href/);
  sfx.toast('y', { action: { label: 'Apri', href: 'data:text/html,hi' } });
  assert.equal(stackOf().children[1].children.some((c) => c.className === 'sfx-toast-action'), false);
  sfx.toast('z', { action: { label: 'Apri', href: '/file/1' } });
  const link = stackOf().children[2].children.find((c) => c.className === 'sfx-toast-action');
  assert.equal(link.tagName, 'a');
  assert.equal(link.href, 'https://example.test/file/1');
});

test('action buttons run their callback with the handle, then close', () => {
  const { sfx, stackOf } = makeEnv();
  let seen;
  const handle = sfx.toast('Eliminato', { action: { label: 'Annulla', onClick: (event, h) => { seen = h; } } });
  stackOf().children[0].children.find((c) => c.className === 'sfx-toast-action').click();
  assert.equal(seen, handle);
  assert.equal(sfx.toast.count(), 0);
});

test('progress uses a native progress element and keeps the toast until done', () => {
  const { sfx, stackOf, advance } = makeEnv();
  const handle = sfx.toast('Upload', { progress: 0.25 });
  const el = stackOf().children[0];
  const bar = el.children.find((c) => c.tagName === 'progress');
  assert.equal(bar.value, 0.25);
  advance(60000);
  assert.equal(sfx.toast.count(), 1);
  handle.update({ progress: 7 });
  assert.equal(bar.value, 1, 'clamped to 0..1');
  advance(4000);
  assert.equal(sfx.toast.count(), 0);
});

test('promise: loading, then success or error, original promise returned', async () => {
  const { sfx, stackOf, announcer, advance } = makeEnv();
  const ok = Promise.resolve({ name: 'foto.png' });
  const returned = sfx.toast.promise(ok, { loading: 'Carico', success: (v) => 'Fatto: ' + v.name });
  assert.equal(returned, ok);
  const el = stackOf().children[0];
  assert.match(el.className, /sfx-toast-loading/);
  assert.equal(el.attrs['aria-busy'], 'true');
  await ok;
  await null;
  assert.equal(textOf(el), 'Fatto: foto.png');
  assert.match(el.className, /sfx-toast-ok/);
  assert.equal(el.hasAttribute('aria-busy'), false);

  const failing = Promise.reject(new Error('rete'));
  sfx.toast.promise(failing, { loading: 'Invio', error: (e) => ({ text: 'Errore: ' + e.message }) }).catch(() => {});
  await failing.catch(() => {});
  await null;
  const errorEl = stackOf().children[1];
  assert.match(errorEl.className, /sfx-toast-error/);
  advance(60);
  assert.equal(announcer('alert').textContent, 'Errore: rete');
});

test('spring settles on target and a retarget keeps position and velocity (no jump)', () => {
  const { sfx } = makeEnv();
  const step = sfx.toast._spring;
  const spring = { stiffness: 420, damping: 28 };
  const state = { x: 0, v: 0 };
  for (let i = 0; i < 60; i++) step(state, 100, spring, 1 / 120);
  const before = { ...state };
  step(state, -50, spring, 1 / 120);
  // The target moved 150px; the toast moves only a few px in one step, continuously.
  assert.ok(Math.abs(state.x - before.x) < 10, 'no jump on retarget');
  assert.ok(Math.abs(state.v - before.v) < 600, 'velocity carries over');
  for (let i = 0; i < 2000; i++) step(state, -50, spring, 1 / 120);
  assert.ok(Math.abs(state.x + 50) < 0.01 && Math.abs(state.v) < 0.01);
});

test('stack: newest at the edge, older lifted, leaving toast fades and is removed', () => {
  const { sfx, stackOf, runFrames } = makeEnv();
  const first = sfx.toast('uno', { tone: 'error' });
  sfx.toast('due', { tone: 'error' });
  runFrames();
  const [oldEl, newEl] = stackOf().children;
  assert.equal(newEl.style.translate, '0 0.00px');
  assert.equal(oldEl.style.translate, '0 -50.00px', '40px tall + 10px gap, upwards from the bottom');
  assert.equal(newEl.style.opacity, '1');
  first.dismiss();
  runFrames();
  assert.equal(stackOf().children.length, 1);
});

test('reduced motion: no springs, dismissed toasts go at once', () => {
  const { sfx, stackOf } = makeEnv({ reduced: true });
  const handle = sfx.toast('x', { tone: 'error' });
  handle.dismiss();
  assert.equal(stackOf(), null);
});

test('themes: class, one effect per moment, tone effect on change, enter hook cancelled', () => {
  const { sfx, stackOf } = makeEnv();
  const fired = [];
  ['arrive', 'pop', 'zig'].forEach((name) => sfx.register(name, (fx) => fired.push([name, fx.el])));
  let cancelled = 0;
  sfx.toast.theme('t', {
    className: 'sfx-toast-t',
    effects: { show: 'arrive', ok: 'pop', error: 'zig' },
    enter: () => () => { cancelled++; }
  });
  const handle = sfx.toast('Carico', { theme: 't', loading: true });
  const el = stackOf().children[0];
  assert.match(el.className, /sfx-toast-t/);
  assert.deepEqual(fired.map((f) => f[0]), ['arrive']);
  assert.equal(fired[0][1], el);
  handle.update({ text: 'Fatto', tone: 'ok', loading: false });
  assert.deepEqual(fired.map((f) => f[0]), ['arrive', 'pop']);
  assert.equal(cancelled, 1, 'text change restarts the enter hook');
  sfx.toast('No', { theme: 't', tone: 'error' });
  assert.deepEqual(fired.map((f) => f[0]), ['arrive', 'pop', 'zig']);
  assert.throws(() => sfx.toast.theme('', {}), { name: 'TypeError' });
});

test('Memphis pack registers its toast theme', () => {
  const { sfx, load, stackOf } = makeEnv();
  load(MEMPHIS);
  sfx.toast('Ciao', { theme: 'memphis' });
  assert.match(stackOf().children[0].className, /sfx-toast-memphis/);
});

test('config validates position and moves the stack', () => {
  const { sfx, stackOf, warnings } = makeEnv();
  sfx.toast('x');
  sfx.toast.config({ position: 'top-center', label: 'Avvisi' });
  assert.equal(stackOf().className, 'sfx-toasts sfx-toasts-top-center');
  assert.equal(stackOf().attrs['aria-label'], 'Avvisi');
  const result = sfx.toast.config({ position: 'middle' });
  assert.equal(result.position, 'top-center');
  assert.match(warnings.join(), /unknown toast position/);
});
