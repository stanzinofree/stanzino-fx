# Changelog

## Unreleased

- Toasts (`stanzino-fx-toast.js` + `stanzino-fx-toast.css`, MIT, optional): `sfx.toast(text, opts)` → `{ update, dismiss }`, tones ok/info/warn/error, persistent errors, safe action button or link, 0..1 progress, `sfx.toast.promise`, stack with hand-written spring physics (interruptible, no jumps), pause on hover/focus/hidden tab, Escape closes the newest, aria-live announcer, reduced motion, `max` cap, listeners and timers released when the stack empties. Themes: `sfx.toast.theme(name, { className, effects, spring, enter })`.
- Memphis pack: `memphis` toast theme (`arrive` on show, `pop` on ok, `zigzag` on error, sticker tilt).
- `skins/memphis.css`: toast stack, tone tokens `--skin-ok/info/warn/error/mark-ink`, action and close button.
- `skins/memphis.css` (MIT): pure-CSS skin for native controls (buttons, range, checkbox, switch, radio, progress, tooltip, toast), scoped to `.sfx-skin-memphis` and wrapped in `:where()`. No engine change.

## 0.4.1 — 2026-11-28

- Pixel font: I and 1 span the full cell width, so words like PIXEL no longer look split.

## 0.4.0 — 2026-11-28

- Built-in 5×7 pixel font: `fx.text(x, y, text, options)` spawns a label drawn cell by cell on the canvas, identical on every OS, no font file, CSP-safe. 60 glyphs (A–Z, 0–9, punctuation), lowercase maps to uppercase. `sfx.glyphs` lists them.
- Stanzino Pixel font file (`fonts/stanzino-pixel.woff2`, `.ttf`, MIT), generated from the engine's glyph table by `scripts/build-font.py`.
- Memphis `shout`: the element's `data-sfx-text` (default WOW!) in the pixel font over a ring of rays.

## 0.3.0 — 2026-11-28

- Ambient effects: `sfx.ambient(name, density)` and `data-sfx-ambient` / `data-sfx-density` run one page-wide effect on the frame loop. Silent, paused with the tab, off under reduced motion, held to half the particle budget.

## 0.2.0 — 2026-11-28

- Native controls: `data-sfx-input` and `data-sfx-change` (range sliders with thumb origin and fling speed, checkboxes, switches, radios).
- Script-driven state: `data-sfx-complete` (progress reaching max) and `data-sfx-show` (hidden removed, open set, popover opened).
- Optional 8-bit sounds via Web Audio: `sfx.sound(on, volume)`, off by default; they still play under reduced motion.
- `sfx.reduceMotion(true|false|null)` to force or release reduced motion.
- Per-pack fallback palette: `sfx.register(name, fn, { colors })`.
- Particles: tail fade, `outline`, `flip`; `emit()` takes `{ value, speed }`.
- Memphis pack: 16 effects (buttons, undo/close/delete, slider, checkbox, switch, radio, rating, progress, toast/tooltip).

## 0.1.0

- Engine (`window.sfx`, lazy canvas overlay, particle cap, reduced motion), Memphis pack (confetti, zigzag, pop, stamp, sun-burst), demo, tests.
