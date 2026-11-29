(function () {
  'use strict';
  var sfx = window.sfx;
  if (!sfx || !sfx.toast) return;
  var toast = sfx.toast;

  toast.config({ theme: 'memphis', label: 'Notifiche', closeLabel: 'Chiudi' });

  function wait(ms, fail) {
    return new Promise(function (resolve, reject) {
      setTimeout(function () { (fail ? reject : resolve)(fail ? new Error('rete non raggiungibile') : { name: 'foto.png' }); }, ms);
    });
  }

  function upload() {
    var handle = toast('Carico foto.png', { progress: 0 });
    var progress = 0;
    var timer = setInterval(function () {
      progress = Math.min(1, progress + 0.07 + Math.random() * 0.08);
      if (progress < 1) return handle.update({ progress: progress });
      clearInterval(timer);
      handle.update({ text: 'foto.png caricata', tone: 'ok', progress: null });
    }, 220);
  }

  var demos = {
    ok: function () { toast('Modifiche salvate', { tone: 'ok' }); },
    info: function () { toast('Nuova versione disponibile', { tone: 'info' }); },
    warn: function () { toast('Spazio quasi esaurito', { tone: 'warn' }); },
    error: function () { toast('Impossibile salvare: sei offline', { tone: 'error' }); },
    undo: function () {
      toast('Bozza eliminata', {
        duration: 6000,
        action: { label: 'Annulla', onClick: function () { toast('Bozza ripristinata', { tone: 'ok' }); } }
      });
    },
    upload: upload,
    'promise-ok': function () {
      toast.promise(wait(1600), { loading: 'Invio in corso…', success: function (v) { return 'Inviato ' + v.name; }, error: 'Invio fallito' });
    },
    'promise-fail': function () {
      toast.promise(wait(1600, true), {
        loading: 'Invio in corso…',
        error: function (e) { return { text: 'Errore: ' + e.message, action: { label: 'Riprova', onClick: demos['promise-ok'] } }; }
      }).catch(function () {});
    },
    burst: function () {
      for (var i = 1; i <= 8; i++) toast('Messaggio ' + i, { tone: ['ok', 'info', 'warn'][i % 3] });
    },
    clear: function () { toast.clear(); }
  };

  document.addEventListener('click', function (event) {
    var button = event.target.closest && event.target.closest('[data-demo]');
    if (button && demos[button.getAttribute('data-demo')]) demos[button.getAttribute('data-demo')]();
  });

  function onChange(id, fn) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('change', function () { fn(el); });
  }
  onChange('position', function (el) { toast.config({ position: el.value }); });
  onChange('theme', function (el) { toast.config({ theme: el.checked ? 'memphis' : null }); });
  onChange('sound', function (el) { sfx.sound(el.checked); });
  onChange('motion', function (el) { sfx.reduceMotion(el.checked ? true : null); });
})();
