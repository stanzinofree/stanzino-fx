# stanzino-fx

Playful UI effects (confetti, zigzag, pop, stamp, sun-burst, undo, close, delete, slide, fling, check, toggle, pick, finish, star, arrive, shout) for clicks and actions. One vanilla file, no build, no dependencies, works under a strict CSP (`script-src 'self'; style-src 'self'`).

```html
<script defer src="stanzino-fx.js"></script>
<script defer src="packs/memphis.js"></script>
<button data-sfx="confetti">Save</button>
```

```js
sfx.emit(element, 'confetti pop');          // programmatic, space-separated names
sfx.register('my-effect', function (fx) {   // fx: el, x, y, colors, spawn, animate, random, pick, tone
  fx.spawn({ x: fx.x, y: fx.y, vy: -200, ay: 600, ttl: 1, color: fx.pick(fx.colors) });
});
```

Labels use a built-in 5×7 pixel font drawn on the canvas, so they look the same on every OS and need no font file (uppercase, digits and common punctuation; `sfx.glyphs` lists them):

```js
fx.text(fx.x, fx.y - 30, 'LEVEL UP!', { size: 3, color: fx.colors[2], vy: -80, drag: 1.2 });
// size = pixel cell in px; outline defaults to ink, pass outline: null to drop it
```

The same glyphs ship as a font file, **Stanzino Pixel** (`fonts/stanzino-pixel.woff2` and `.ttf`, MIT), built from the engine's table by `scripts/build-font.py` (fontTools in a venv, see `--help`). Glyphs are drawn as ASCII art in `scripts/glyphs.py`, which writes the table into the engine:

```css
@font-face { font-family: "Stanzino Pixel"; src: url("fonts/stanzino-pixel.woff2") format("woff2"); }
```

Optional 8-bit sounds, synthesized with Web Audio (no audio files), **off by default**:

```js
sfx.sound(true, 0.5);   // on, volume 0..1
sfx.sound(false);       // off
// in an effect: fx.tone([{ freq: 440, to: 880, at: 0, duration: 0.1, wave: 'square', volume: 0.12 }])
```

Native controls keep their own markup and accessibility; attach effects per event:

```html
<input type="range" data-sfx-input="slide" data-sfx-change="fling">
<input type="checkbox" data-sfx-change="check">
<input type="checkbox" role="switch" data-sfx-change="toggle">
<input type="radio" name="plan" data-sfx-change="pick">
```

- `data-sfx` fires on click, `data-sfx-input` while the value changes (60 ms throttle on ranges), `data-sfx-change` on commit (a range commits on release).
- Range effects start at the thumb and get `fx.value` (0..1) and `fx.speed` (signed, per second; non-zero only if the thumb was still moving on release). Checkboxes and radios get `fx.value = checked`.
- `data-sfx-complete` fires once when a `<progress>` (or `role="progressbar"` with `aria-valuenow`) reaches its max, from the bar's end; it re-arms when the value drops.
- `data-sfx-show` fires when an element appears: `hidden` removed, `open` set (dialog, details) or a popover opened. Works for toasts, tooltips and dialogs your code already toggles.
- Styled range thumbs: declare their size with `--sfx-thumb-size` so the effect lines up (default 16px; horizontal, left-to-right ranges).

Ambient effects run page-wide on their own (snowfall, falling petals) until stopped. One at a time, silent, paused with the tab, off under reduced motion, capped at half the particle budget:

```html
<body data-sfx-ambient="snowfall" data-sfx-density="0.5">
```

```js
sfx.ambient('snowfall', 0.5);   // start; density 0..1 arrives as fx.value
sfx.ambient(null);              // stop
```

Theme with `--sfx-1` … `--sfx-6` on the element or any ancestor. Packs can ship their own fallback palette: `sfx.register(name, fn, { colors: [...] })`.

- Canvas overlay is created on first effect and removed when idle; max 400 particles.
- Effects are decoration only: `delete` or `close` never hide or remove the element, your app does.
- `prefers-reduced-motion`: no particles or element motion, only a short opacity nod; sounds still play if enabled. Effects can read `fx.reduced`. Force a mode with `sfx.reduceMotion(true|false)`, back to the OS setting with `sfx.reduceMotion(null)`.
- Delegated clicks skip `disabled` and `aria-disabled="true"`; keyboard activation bursts from the element center.

**Skins.** `skins/memphis.css` (MIT) dresses native controls to match the Memphis effects, in pure CSS: one class on any container.

```html
<link rel="stylesheet" href="skins/memphis.css">
<body class="sfx-skin-memphis">
  <button class="sfx-primary">Save</button>
  <input type="checkbox" role="switch">
  <span class="sfx-tooltip" role="tooltip">…</span>
```

It styles buttons, range, checkbox, switch, radio, progress, `.sfx-tooltip`, `.sfx-toast` and the toast stack with hover, active, disabled and focus states, and sets `--sfx-1..6`. Rules sit in `:where()`, so your selectors always win; recolour with tokens such as `--skin-accent` or `--skin-radius`. The file is generated (see its header): the Arcade, Seasons, Terminal and Holidays skins come with the premium packs, or all together as [Skins](https://stanzinofree.gumroad.com/l/apzqow).

**Toasts.** `stanzino-fx-toast.js` (MIT, optional) adds `sfx.toast` on top of the engine: a stack of notifications that move on a spring, interruptible without jumps.

```html
<link rel="stylesheet" href="stanzino-fx-toast.css">
<script defer src="stanzino-fx.js"></script>
<script defer src="stanzino-fx-toast.js"></script>
<script defer src="packs/memphis.js"></script>   <!-- optional: 'memphis' toast theme -->
```

```js
var t = sfx.toast('Uploading', { progress: 0 });    // tone: ok | info | warn | error
t.update({ progress: 0.5 });
t.update({ text: 'Uploaded', tone: 'ok', progress: null });
sfx.toast('Draft deleted', { action: { label: 'Undo', onClick: restore } });
sfx.toast.promise(save(), { loading: 'Saving', success: 'Saved', error: (e) => 'Error: ' + e.message });
sfx.toast.config({ position: 'top-center', max: 5, theme: 'memphis', label: 'Notifications', closeLabel: 'Close' });
sfx.toast.theme('mine', { className: 'my-toast', effects: { show: 'arrive', ok: 'pop' }, spring: { stiffness: 520, damping: 22 }, enter: (t) => cancelFn });
```

- Errors, loading and unfinished progress stay until closed; the rest leave after 4 s (`duration` in ms, `Infinity` to keep).
- The countdown pauses on hover, on focus and while the tab is hidden; Escape closes the newest unless a dialog is open or the key was already handled.
- Text goes through `textContent` only; action links accept `http(s)` and relative URLs, anything else is refused. No inline styles, so `style-src 'self'` holds.
- One polite and one assertive live region read each message once; reduced motion drops the spring and the canvas effects.
- `effect` on a toast, or `effects` in a theme, fire any registered effect through `sfx.emit`; sounds come from the effect (`fx.tone`) and stay off until `sfx.sound(true)`.

Demo: `demo/toasts/`.

**Live demo: https://stanzino-fx.vercel.app/demo/**

**Premium packs** (Gumroad, 7 € minimum each, or all four for 19 € (15 € with code HOLIDAYS15 until 8 December)):

- [Arcade](https://stanzinofree.gumroad.com/l/pyxbz): 13 8-bit effects for buttons and native controls
- [Seasons](https://stanzinofree.gumroad.com/l/dsnsed): snow, sakura, leaves and fireflies, also page-wide
- [Terminal](https://stanzinofree.gumroad.com/l/jdfbsm): glitch, typeout, error beeps and code rain
- [Holidays](https://stanzinofree.gumroad.com/l/lighs): fireworks, gifts, champagne and a New Year countdown
- [Skins](https://stanzinofree.gumroad.com/l/apzqow): the Arcade, Seasons, Terminal and Holidays control skins on their own (each pack already includes its own)
- [Bundle](https://stanzinofree.gumroad.com/l/ggijfq): all four packs plus Skins

Demo: serve the repo (`python3 -m http.server`) and open `/demo/`. Deployed on Vercel from `main` (static, no build): `vercel.json` sends `/` to `/demo/` and sets the CSP as a real header. Tests: `node --test`.

MIT © stanzinofree
