/*! stanzino-fx toast — themed toasts on top of stanzino-fx — MIT */
// Load after stanzino-fx.js. Adds sfx.toast; no new global.
(function (root) {
  'use strict';
  var sfx = root.sfx;
  var doc = root.document;
  if (!sfx) {
    if (root.console) root.console.warn('[sfx] stanzino-fx-toast.js needs stanzino-fx.js first');
    return;
  }
  if (sfx.toast || !doc) return;

  var TONES = ['ok', 'info', 'warn', 'error'];
  var POSITIONS = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'];
  var DEFAULT_DURATION = 4000; // ms
  var GAP = 10; // px between stacked toasts
  var ENTER_OFFSET = 24; // px a toast travels in from the edge
  var STEP = 1 / 120; // physics substep, s
  var MAX_STEP = 0.05; // clamps big frame gaps, like the engine
  var DEFAULT_SPRING = { stiffness: 420, damping: 28 }; // slightly under-damped: one soft overshoot
  var ANNOUNCE_DELAY = 50; // ms; a changed live region is read, an unchanged one is not

  var settings = { position: 'bottom-right', max: 5, theme: null, label: 'Notifications', closeLabel: 'Close' };
  var themes = Object.create(null);
  var toasts = []; // oldest first
  var stack = null;
  var announcers = null;
  var announceTimer = 0;
  var frameId = 0;
  var lastTime = 0;
  var nextId = 1;
  var paused = { hover: false, focus: false, hidden: false };
  var returnFocus = null;

  function warn(message) { if (root.console) root.console.warn('[sfx] ' + message); }
  function now() { return Date.now(); }
  function reduced() { return !!(sfx.reduceMotion && sfx.reduceMotion()); }

  // One semi-implicit Euler step of a damped spring (mass 1). Pure: easy to test.
  // State keeps its velocity across target changes, so a retarget never jumps.
  function springStep(state, target, spring, dt) {
    var force = -spring.stiffness * (state.x - target) - spring.damping * state.v;
    state.v += force * dt;
    state.x += state.v * dt;
    return state;
  }

  function settle(state, target, epsilon) {
    if (Math.abs(state.x - target) > epsilon || Math.abs(state.v) > epsilon * 10) return false;
    state.x = target;
    state.v = 0;
    return true;
  }

  // Only http(s) and same-origin relative links; javascript:, data: and friends are refused.
  function safeHref(href) {
    var url;
    try {
      url = new root.URL(String(href), root.location ? root.location.href : undefined);
    } catch (error) {
      return null;
    }
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  }

  function isFiniteDuration(value) { return typeof value === 'number' && value > 0 && isFinite(value); }

  function defaultDuration(state) {
    if (state.tone === 'error' || state.loading) return Infinity;
    if (typeof state.progress === 'number' && state.progress < 1) return Infinity;
    return DEFAULT_DURATION;
  }

  function clampProgress(value) {
    if (value === null || value === undefined) return null;
    var number = Number(value);
    return isNaN(number) ? null : Math.min(1, Math.max(0, number));
  }

  // --- DOM --------------------------------------------------------------

  function element(tag, className) {
    var el = doc.createElement(tag);
    if (className) el.className = className;
    return el;
  }

  // Visually hidden via CSSOM, so announcements work even without the stylesheet.
  function hideVisually(el) {
    var s = el.style;
    s.position = 'absolute';
    s.width = '1px';
    s.height = '1px';
    s.margin = '-1px';
    s.overflow = 'hidden';
    s.clip = 'rect(0 0 0 0)';
    s.whiteSpace = 'nowrap';
  }

  function makeAnnouncer(role, live) {
    var el = element('div', 'sfx-toast-announcer');
    el.setAttribute('role', role);
    el.setAttribute('aria-live', live);
    el.setAttribute('aria-atomic', 'true');
    hideVisually(el);
    doc.body.appendChild(el);
    return el;
  }

  function stackClass() { return 'sfx-toasts sfx-toasts-' + settings.position; }

  function ensureStack() {
    if (stack) return;
    stack = element('div', stackClass());
    stack.setAttribute('role', 'region');
    stack.setAttribute('aria-label', settings.label);
    stack.addEventListener('pointerover', onPointerOver);
    stack.addEventListener('pointerout', onPointerOut);
    stack.addEventListener('focusin', onFocusIn);
    stack.addEventListener('focusout', onFocusOut);
    doc.body.appendChild(stack);
    announcers = { polite: makeAnnouncer('status', 'polite'), assertive: makeAnnouncer('alert', 'assertive') };
    doc.addEventListener('keydown', onKeyDown);
    doc.addEventListener('visibilitychange', onVisibility);
    paused.hidden = doc.visibilityState === 'hidden';
  }

  function teardown() {
    stack.removeEventListener('pointerover', onPointerOver);
    stack.removeEventListener('pointerout', onPointerOut);
    stack.removeEventListener('focusin', onFocusIn);
    stack.removeEventListener('focusout', onFocusOut);
    doc.removeEventListener('keydown', onKeyDown);
    doc.removeEventListener('visibilitychange', onVisibility);
    [stack, announcers.polite, announcers.assertive].forEach(function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    root.clearTimeout(announceTimer);
    stack = null;
    announcers = null;
    returnFocus = null;
    paused.hover = paused.focus = false;
  }

  function announce(text, tone) {
    var target = tone === 'error' ? announcers.assertive : announcers.polite;
    var other = target === announcers.polite ? announcers.assertive : announcers.polite;
    other.textContent = '';
    target.textContent = '';
    root.clearTimeout(announceTimer);
    announceTimer = root.setTimeout(function () { if (announcers) target.textContent = text; }, ANNOUNCE_DELAY);
  }

  function buildToast(toast) {
    var el = element('div');
    toast.textEl = element('span', 'sfx-toast-text');
    toast.closeEl = element('button', 'sfx-toast-close');
    toast.closeEl.type = 'button';
    toast.closeEl.setAttribute('aria-label', settings.closeLabel);
    toast.closeEl.textContent = '×';
    toast.closeEl.addEventListener('click', function () { dismiss(toast); });
    el.appendChild(toast.textEl);
    el.appendChild(toast.closeEl);
    toast.el = el;
  }

  function renderAction(toast) {
    if (toast.actionEl) toast.el.removeChild(toast.actionEl);
    toast.actionEl = null;
    var action = toast.state.action;
    if (!action || !action.label) return;
    var href = action.href !== undefined ? safeHref(action.href) : null;
    if (action.href !== undefined && !href) return warn('toast action refused: unsafe href');
    var el = element(href ? 'a' : 'button', 'sfx-toast-action');
    el.textContent = String(action.label);
    if (href) el.href = href;
    else el.type = 'button';
    el.addEventListener('click', function (event) {
      if (typeof action.onClick === 'function') {
        try { action.onClick(event, toast.handle); } catch (error) { if (root.console) root.console.error('[sfx] toast action failed', error); }
      }
      dismiss(toast);
    });
    toast.el.insertBefore(el, toast.closeEl);
    toast.actionEl = el;
  }

  function renderProgress(toast) {
    var value = toast.state.progress;
    if (value === null) {
      if (toast.progressEl) toast.el.removeChild(toast.progressEl);
      toast.progressEl = null;
      return;
    }
    if (!toast.progressEl) {
      toast.progressEl = element('progress', 'sfx-toast-progress');
      toast.progressEl.max = 1;
      toast.el.insertBefore(toast.progressEl, toast.actionEl || toast.closeEl);
    }
    toast.progressEl.value = value;
  }

  function render(toast) {
    var state = toast.state;
    var theme = themes[state.theme];
    var classes = ['sfx-toast', 'sfx-toast-' + state.tone];
    if (state.loading) classes.push('sfx-toast-loading');
    if (theme && theme.className) classes.push(theme.className);
    toast.el.className = classes.join(' ');
    toast.el.setAttribute('data-tone', state.tone);
    if (state.loading) toast.el.setAttribute('aria-busy', 'true');
    else toast.el.removeAttribute('aria-busy');
    // Only on change: a theme may be typing the text out right now.
    if (toast.renderedText !== state.text) toast.textEl.textContent = state.text;
    toast.renderedText = state.text;
    renderAction(toast);
    renderProgress(toast);
  }

  // --- motion -----------------------------------------------------------

  function springOf(toast) {
    var theme = themes[toast.state.theme];
    return (theme && theme.spring) || DEFAULT_SPRING;
  }

  function fromBottom() { return settings.position.indexOf('bottom') === 0; }

  // Newest sits at the edge; older ones move away from it by the height of the newer.
  function layout() {
    var direction = fromBottom() ? -1 : 1;
    var offset = 0;
    for (var i = toasts.length - 1; i >= 0; i--) {
      var toast = toasts[i];
      if (toast.leaving) continue;
      toast.targetY = offset * direction;
      if (toast.fresh) toast.y.x = toast.targetY;
      toast.fresh = false;
      offset += (toast.el.offsetHeight || 0) + GAP;
    }
    startLoop();
  }

  function paint(toast) {
    var presence = Math.min(1, Math.max(0, toast.presence.x));
    var edge = fromBottom() ? 1 : -1;
    var y = toast.y.x + (1 - toast.presence.x) * ENTER_OFFSET * edge;
    // translate, not transform: pack effects animate transform with WAAPI and the two compose.
    toast.el.style.translate = '0 ' + y.toFixed(2) + 'px';
    toast.el.style.opacity = String(presence);
  }

  // Advances one toast by dt; returns true once both springs are at rest.
  function advance(toast, dt) {
    var presenceTarget = toast.leaving ? 0 : 1;
    if (reduced()) {
      toast.y.x = toast.targetY;
      toast.presence.x = presenceTarget;
      toast.y.v = toast.presence.v = 0;
      return true;
    }
    var spring = springOf(toast);
    var steps = Math.max(1, Math.ceil(dt / STEP));
    for (var i = 0; i < steps; i++) {
      springStep(toast.y, toast.targetY, spring, dt / steps);
      springStep(toast.presence, presenceTarget, spring, dt / steps);
    }
    var still = settle(toast.y, toast.targetY, 0.5);
    return settle(toast.presence, presenceTarget, 0.002) && still;
  }

  function startLoop() {
    if (frameId || !toasts.length) return;
    lastTime = 0;
    frameId = root.requestAnimationFrame(tick);
  }

  function tick(time) {
    var dt = lastTime ? Math.min((time - lastTime) / 1000, MAX_STEP) : 1 / 60;
    lastTime = time;
    var moving = false;
    toasts.slice().forEach(function (toast) {
      var rest = advance(toast, dt);
      paint(toast);
      if (rest && toast.leaving) remove(toast);
      else if (!rest) moving = true;
    });
    frameId = moving ? root.requestAnimationFrame(tick) : 0;
  }

  // --- timers -----------------------------------------------------------

  function isPaused() { return paused.hover || paused.focus || paused.hidden; }

  function startTimer(toast) {
    root.clearTimeout(toast.timer);
    toast.timer = 0;
    if (toast.leaving || !isFiniteDuration(toast.remaining) || isPaused()) return;
    toast.startedAt = now();
    toast.timer = root.setTimeout(function () { dismiss(toast); }, toast.remaining);
  }

  function pauseTimer(toast) {
    if (!toast.timer) return;
    root.clearTimeout(toast.timer);
    toast.timer = 0;
    toast.remaining = Math.max(0, toast.remaining - (now() - toast.startedAt));
  }

  function syncTimers() {
    toasts.forEach(isPaused() ? pauseTimer : startTimer);
  }

  function setPaused(key, value) {
    if (paused[key] === value) return;
    paused[key] = value;
    syncTimers();
  }

  // --- events -----------------------------------------------------------

  function inStack(node) { return !!(node && stack && stack.contains(node)); }

  function onPointerOver() { setPaused('hover', true); }
  function onPointerOut(event) { if (!inStack(event.relatedTarget)) setPaused('hover', false); }

  function onFocusIn(event) {
    if (!paused.focus && !inStack(event.relatedTarget)) returnFocus = event.relatedTarget || null;
    setPaused('focus', true);
  }

  function onFocusOut(event) { if (!inStack(event.relatedTarget)) setPaused('focus', false); }

  function onVisibility() { setPaused('hidden', doc.visibilityState === 'hidden'); }

  // An open dialog owns Escape; so does anyone who already handled the key.
  function onKeyDown(event) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (doc.querySelector && doc.querySelector('dialog[open]')) return;
    var newest = activeToasts().pop();
    if (newest) dismiss(newest);
  }

  // --- effects and themes -----------------------------------------------

  function emitEffects(toast, names) {
    var list = names.filter(Boolean).join(' ');
    if (list && sfx.emit) sfx.emit(toast.el, list);
  }

  function runEnter(toast) {
    if (toast.cancelEnter) toast.cancelEnter();
    toast.cancelEnter = null;
    var theme = themes[toast.state.theme];
    if (!theme || typeof theme.enter !== 'function') return;
    try {
      var cancel = theme.enter({ el: toast.el, textEl: toast.textEl, text: toast.state.text, tone: toast.state.tone, reduced: reduced() });
      if (typeof cancel === 'function') toast.cancelEnter = cancel;
    } catch (error) {
      if (root.console) root.console.error('[sfx] toast theme failed', error);
    }
  }

  function toneEffects(toast) {
    var theme = themes[toast.state.theme];
    return theme && theme.effects ? theme.effects[toast.state.tone] : null;
  }

  function registerTheme(name, definition) {
    if (typeof name !== 'string' || !name) throw new TypeError('sfx.toast.theme: name must be a non-empty string');
    if (!definition || typeof definition !== 'object') throw new TypeError('sfx.toast.theme: definition must be an object');
    var spring = definition.spring;
    themes[name] = {
      className: typeof definition.className === 'string' ? definition.className : '',
      effects: definition.effects && typeof definition.effects === 'object' ? definition.effects : {},
      spring: spring && spring.stiffness > 0 && spring.damping >= 0 ? { stiffness: spring.stiffness, damping: spring.damping } : null,
      enter: typeof definition.enter === 'function' ? definition.enter : null
    };
  }

  // --- lifecycle --------------------------------------------------------

  function activeToasts() { return toasts.filter(function (toast) { return !toast.leaving; }); }

  function normalize(base, options) {
    var state = {};
    for (var key in base) state[key] = base[key];
    for (key in options) if (options[key] !== undefined) state[key] = options[key];
    state.text = String(state.text === undefined || state.text === null ? '' : state.text);
    if (TONES.indexOf(state.tone) < 0) state.tone = 'info';
    state.progress = clampProgress(state.progress);
    state.loading = !!state.loading;
    if (state.theme && !themes[state.theme]) {
      warn('unknown toast theme: ' + state.theme);
      state.theme = null;
    }
    return state;
  }

  function resetDuration(toast, options) {
    var explicit = options && options.duration !== undefined;
    toast.remaining = explicit ? Number(options.duration) : defaultDuration(toast.state);
    if (isNaN(toast.remaining)) toast.remaining = defaultDuration(toast.state);
    startTimer(toast);
  }

  function enforceMax() {
    var active = activeToasts();
    while (active.length > settings.max) {
      var victim = active.filter(function (toast) { return isFiniteDuration(toast.remaining); })[0] || active[0];
      dismiss(victim);
      active.splice(active.indexOf(victim), 1);
    }
  }

  function create(text, options) {
    if (text && typeof text === 'object') {
      options = text;
      text = options.text;
    }
    ensureStack();
    var toast = { id: nextId++, timer: 0, fresh: true, leaving: false, targetY: 0, y: { x: 0, v: 0 }, presence: { x: 0, v: 0 } };
    toast.state = normalize({ tone: 'info', progress: null, action: null, theme: settings.theme }, options || {});
    toast.state.text = String(text === undefined || text === null ? '' : text);
    buildToast(toast);
    render(toast);
    toast.handle = makeHandle(toast);
    toasts.push(toast);
    stack.appendChild(toast.el);
    paint(toast);
    layout();
    resetDuration(toast, options);
    announce(toast.state.text, toast.state.tone);
    runEnter(toast);
    // One theme effect per moment: the tone's own if it has one, else the generic entrance.
    var theme = themes[toast.state.theme];
    emitEffects(toast, [toneEffects(toast) || (theme && theme.effects.show), toast.state.effect]);
    enforceMax();
    return toast.handle;
  }

  function update(toast, options) {
    if (toast.leaving || !options) return;
    var previous = toast.state;
    toast.state = normalize(previous, options);
    render(toast);
    layout();
    resetDuration(toast, options);
    if (toast.state.text !== previous.text || toast.state.tone !== previous.tone) {
      announce(toast.state.text, toast.state.tone);
      runEnter(toast);
    }
    var effects = [options.effect];
    if (toast.state.tone !== previous.tone) effects.unshift(toneEffects(toast));
    emitEffects(toast, effects);
  }

  // Focus inside a closing toast moves to a sibling, or back where it came from.
  function rescueFocus(toast) {
    if (!toast.el.contains || !toast.el.contains(doc.activeElement)) return;
    var sibling = activeToasts().pop();
    var target = sibling ? sibling.closeEl : returnFocus;
    if (target && target.focus && (sibling || doc.body.contains(target))) target.focus();
  }

  function dismiss(toast) {
    if (toast.leaving) return;
    toast.leaving = true;
    root.clearTimeout(toast.timer);
    toast.timer = 0;
    if (toast.cancelEnter) toast.cancelEnter();
    toast.cancelEnter = null;
    rescueFocus(toast);
    layout();
    if (reduced()) remove(toast);
  }

  function remove(toast) {
    var index = toasts.indexOf(toast);
    if (index < 0) return;
    toasts.splice(index, 1);
    if (toast.el.parentNode) toast.el.parentNode.removeChild(toast.el);
    if (!toasts.length) teardown();
  }

  function makeHandle(toast) {
    return {
      id: toast.id,
      update: function (options) { update(toast, options); return this; },
      dismiss: function () { dismiss(toast); }
    };
  }

  // --- public helpers ---------------------------------------------------

  function messageOf(message, value) {
    var result = typeof message === 'function' ? message(value) : message;
    if (result === undefined || result === null) return null;
    return typeof result === 'object' ? result : { text: String(result) };
  }

  function settleWith(handle, message, value, tone) {
    var next;
    try {
      next = messageOf(message, value);
    } catch (error) {
      if (root.console) root.console.error('[sfx] toast.promise message failed', error);
    }
    if (!next) return handle.dismiss();
    var options = { tone: tone, loading: false, progress: null };
    for (var key in next) options[key] = next[key];
    handle.update(options);
  }

  // Returns the original promise, so callers keep their own chain and rejections.
  function promiseToast(promise, messages) {
    messages = messages || {};
    var first = messageOf(messages.loading, undefined) || { text: '' };
    var options = { loading: true };
    for (var key in first) options[key] = first[key];
    var handle = create(options);
    Promise.resolve(promise).then(
      function (value) { settleWith(handle, messages.success, value, 'ok'); },
      function (error) { settleWith(handle, messages.error, error, 'error'); }
    );
    return promise;
  }

  function configure(options) {
    options = options || {};
    if (POSITIONS.indexOf(options.position) >= 0) settings.position = options.position;
    else if (options.position !== undefined) warn('unknown toast position: ' + options.position);
    var max = parseInt(options.max, 10);
    if (max >= 1) settings.max = max;
    if (options.theme !== undefined) settings.theme = options.theme || null;
    if (typeof options.label === 'string' && options.label) settings.label = options.label;
    if (typeof options.closeLabel === 'string' && options.closeLabel) settings.closeLabel = options.closeLabel;
    if (stack) {
      stack.className = stackClass();
      stack.setAttribute('aria-label', settings.label);
      layout();
      enforceMax();
    }
    var copy = {};
    for (var key in settings) copy[key] = settings[key];
    return copy;
  }

  create.promise = promiseToast;
  create.theme = registerTheme;
  create.config = configure;
  create.clear = function () { activeToasts().forEach(dismiss); };
  create.count = function () { return activeToasts().length; };
  create._spring = springStep; // internal, exposed for tests
  sfx.toast = create;
})(globalThis);
