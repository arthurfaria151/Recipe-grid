// Cook mode: one step at a time, place saved on every tap, timers that ring on
// the page, and the screen kept awake. No dependencies, no network requests.
(function () {
  'use strict';
  document.documentElement.classList.add('js');

  var KEY_PREFIX = 'recipe-grid:v1:';
  var STALE_MS = 12 * 60 * 60 * 1000;

  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function h(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function readStore(key) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  // ----- Home page: show recipes you're part-way through -----
  $$('[data-recipe-card]').forEach(function (card) {
    var s = readStore(KEY_PREFIX + card.getAttribute('data-recipe-card'));
    var el = $('[data-card-progress]', card);
    if (el && s && s.active && typeof s.step === 'number' && s.total) {
      el.textContent = 'In progress: step ' + (s.step + 1) + ' of ' + s.total;
      el.hidden = false;
    }
  });

  var dataEl = document.getElementById('recipe-data');
  if (!dataEl) return;

  // ----- Recipe page -----
  var R = JSON.parse(dataEl.textContent);
  var KEY = KEY_PREFIX + R.id;
  var body = document.body;
  var baseTitle = document.title;
  var stepEls = $$('.step');
  var storageOk = true;
  var nudge = null; // step id whose timer we asked about before moving on

  function fresh() {
    return { v: 1, view: 'overview', active: false, step: 0, total: R.steps.length, done: {}, added: {}, have: {}, timers: {}, updatedAt: Date.now() };
  }
  var state = (function () {
    var s = null;
    try { var raw = localStorage.getItem(KEY); s = raw ? JSON.parse(raw) : null; } catch (e) { storageOk = false; }
    return s && s.v === 1 ? s : fresh();
  })();
  if (!(state.step >= 0 && state.step < R.steps.length)) state.step = 0;
  ['done', 'added', 'have', 'timers'].forEach(function (k) {
    if (!state[k] || typeof state[k] !== 'object') state[k] = {};
  });
  Object.keys(state.timers).forEach(function (id) { if (!stepById(id)) delete state.timers[id]; });
  state.total = R.steps.length;
  if (state.view === 'cook' && (!state.active || Date.now() - (state.updatedAt || 0) > STALE_MS)) state.view = 'overview';

  function stepById(id) { for (var i = 0; i < R.steps.length; i++) if (R.steps[i].id === id) return R.steps[i]; return null; }
  function current() { return R.steps[state.step]; }

  function save() {
    state.updatedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; } catch (e) { storageOk = false; }
  }

  // ----- Sound -----
  var audio = null;
  function unlockAudio() {
    try {
      if (!audio) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audio = new AC();
      }
      if (audio && audio.state === 'suspended') audio.resume();
    } catch (e) { audio = null; }
  }
  function tone(freq, start, dur, vol) {
    if (!audio) return;
    try {
      var t0 = audio.currentTime + start;
      var o = audio.createOscillator();
      var g = audio.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(audio.destination);
      o.start(t0); o.stop(t0 + dur + 0.05);
    } catch (e) { /* no sound is better than a crash */ }
  }
  var alarmsPlayed = 0;
  function playAlarm() {
    tone(880, 0, 0.2, 0.5); tone(880, 0.3, 0.2, 0.5); tone(1320, 0.6, 0.4, 0.5);
    if (navigator.vibrate) { try { navigator.vibrate([300, 150, 300]); } catch (e) { /* ignore */ } }
    alarmsPlayed++;
    body.setAttribute('data-alarms', String(alarmsPlayed));
  }
  function chime() { tone(660, 0, 0.25, 0.3); tone(990, 0.25, 0.3, 0.3); }

  // ----- Keep the screen on -----
  var canWake = 'wakeLock' in navigator;
  var lock = null;
  var asking = false;
  function wantAwake() {
    if (state.view === 'cook') return true;
    return Object.keys(state.timers).some(function (id) { var t = state.timers[id]; return t.status === 'running' || t.status === 'ringing'; });
  }
  function keepAwake() {
    if (!canWake || lock || asking || !wantAwake() || document.visibilityState !== 'visible') return;
    asking = true;
    navigator.wakeLock.request('screen').then(function (l) {
      lock = l; asking = false;
      l.addEventListener('release', function () { lock = null; });
    }).catch(function () { asking = false; lock = null; });
  }
  function releaseAwake() {
    if (lock && !wantAwake()) { var l = lock; lock = null; l.release().catch(function () {}); }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { tick(); keepAwake(); }
  });

  // ----- Timers -----
  // state.timers[stepId] = { minutes, startedAt, endsAt, status: 'idle'|'running'|'ringing'|'over', reminded }
  function extraMinutes(def) { return def.min >= 15 ? 5 : 1; }
  function mmss(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(s / 60);
    var r = s % 60;
    if (m >= 60) return Math.floor(m / 60) + ':' + pad(m % 60) + ':' + pad(r);
    return m + ':' + pad(r);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function timerOf(id) {
    var def = stepById(id).timer;
    return state.timers[id] || { minutes: def.min, status: 'idle' };
  }
  function startTimer(id, minutes) {
    var def = stepById(id).timer;
    var m = minutes || timerOf(id).minutes || def.min;
    var now = Date.now();
    state.timers[id] = { minutes: m, startedAt: now, endsAt: now + m * 60000, status: 'running', reminded: 0 };
    if (nudge === id) nudge = null;
    save(); render(); keepAwake();
  }
  function isLive(t) { return t && (t.status === 'running' || t.status === 'ringing'); }

  function tick() {
    var now = Date.now();
    var changed = false;
    Object.keys(state.timers).forEach(function (id) {
      var t = state.timers[id];
      if (t.status !== 'running') return;
      if (now >= t.endsAt) { t.status = 'ringing'; changed = true; return; }
      var def = stepById(id).timer;
      if (def.remind && t.endsAt - now > 30000) {
        var due = Math.floor((now - t.startedAt) / (def.remind.every * 60000));
        if (due > (t.reminded || 0)) { t.reminded = due; changed = true; showToast(def.remind.text); chime(); }
      }
    });
    if (changed) { save(); render(); } else { renderTimers(now); }
  }

  var alarmLoop = null;
  function syncAlarm() {
    var ringing = Object.keys(state.timers).some(function (id) { return state.timers[id].status === 'ringing'; });
    body.classList.toggle('is-ringing', ringing);
    if (ringing && !alarmLoop) { playAlarm(); alarmLoop = setInterval(playAlarm, 2500); }
    if (!ringing && alarmLoop) { clearInterval(alarmLoop); alarmLoop = null; }
  }

  // Strip at the top: every live timer, on every step.
  var stripSig = '';
  function renderStrip(now) {
    var strip = $('[data-timer-strip]');
    if (!strip) return;
    var live = R.steps.filter(function (s) { return s.timer && isLive(state.timers[s.id]); });
    var sig = live.map(function (s) { return s.id + ':' + state.timers[s.id].status + ':' + state.timers[s.id].endsAt; }).join('|');
    if (sig !== stripSig) {
      stripSig = sig;
      strip.innerHTML = live.map(function (s) {
        var t = state.timers[s.id];
        if (t.status === 'ringing') {
          return '<div class="timer-chip is-ringing" role="alert"><span class="chip-label">Time\'s up: ' + h(s.timer.label) + '</span>' +
            '<button type="button" class="btn btn-small" data-action="alarm-stop" data-step="' + h(s.id) + '">Stop alarm</button></div>';
        }
        return '<div class="timer-chip"><span class="chip-label">' + CLOCK + h(s.timer.label) + '</span><span class="chip-time" data-chip-time="' + h(s.id) + '"></span></div>';
      }).join('');
    }
    $$('[data-chip-time]', strip).forEach(function (el) {
      var t = state.timers[el.getAttribute('data-chip-time')];
      if (t) el.textContent = mmss(t.endsAt - now);
    });
    var ring = live.filter(function (s) { return state.timers[s.id].status === 'ringing'; })[0];
    var run = live.filter(function (s) { return state.timers[s.id].status === 'running'; })
      .sort(function (a, b) { return state.timers[a.id].endsAt - state.timers[b.id].endsAt; })[0];
    var title = ring ? '⏰ Time\'s up: ' + ring.timer.label
      : run ? mmss(state.timers[run.id].endsAt - now) + ' · ' + run.timer.label + ' · ' + R.title
      : baseTitle;
    if (document.title !== title) document.title = title;
  }
  var CLOCK = '<svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5"/><path d="M9 2h6"/></svg>';

  // The timer box inside each timed step.
  var blockSig = {};
  function renderBlocks(now) {
    $$('[data-timer-step]').forEach(function (box) {
      var id = box.getAttribute('data-timer-step');
      var s = stepById(id);
      var def = s.timer;
      var t = timerOf(id);
      var sig = t.status + ':' + t.minutes + ':' + (t.endsAt || 0) + ':' + (nudge === id);
      if (blockSig[id] !== sig) {
        blockSig[id] = sig;
        box.className = 'timer is-' + t.status + (nudge === id ? ' is-nudged' : '');
        box.innerHTML = blockHtml(s, def, t);
      }
      var cd = $('[data-countdown]', box);
      if (cd && t.endsAt) cd.textContent = mmss(t.endsAt - now);
    });
  }
  function blockHtml(s, def, t) {
    var id = h(s.id);
    var range = def.max > def.min ? def.min + '–' + def.max + ' min' : def.min + ' min';
    if (t.status === 'running') {
      return '<p class="timer-label">' + h(def.label) + '</p>' +
        '<p class="timer-big" data-countdown></p>' +
        (def.kind === 'background' ? '<p class="hint">Carry on with the next steps. This timer stays at the top of the screen.</p>' : '') +
        (def.remind ? '<p class="hint">You\'ll get a reminder every ' + def.remind.every + ' min.</p>' : '') +
        (def.whileYouWait ? '<div class="wait-task"><strong>While you wait, if you like:</strong> ' + h(def.whileYouWait) + '</div>' : '') +
        '<button type="button" class="btn btn-quiet btn-small" data-action="timer-cancel" data-step="' + id + '">Cancel timer</button>';
    }
    if (t.status === 'ringing' || t.status === 'over') {
      var extra = extraMinutes(def);
      return '<p class="timer-big">' + (t.status === 'ringing' ? 'Time\'s up' : 'Timer done') + '</p>' +
        (def.ready ? '<p class="ready">' + h(def.ready) + '</p>' : '') +
        '<div class="timer-row">' +
        (t.status === 'ringing' ? '<button type="button" class="btn btn-primary" data-action="alarm-stop" data-step="' + id + '">Stop alarm</button>' : '') +
        '<button type="button" class="btn" data-action="timer-extend" data-step="' + id + '" data-min="' + extra + '">' + extra + ' more min</button>' +
        '</div>';
    }
    var adjust = def.adjustable
      ? '<div class="timer-row adjust"><button type="button" class="btn btn-small" data-action="timer-adjust" data-step="' + id + '" data-delta="-1" aria-label="One minute less">−1</button>' +
        '<span class="timer-set">' + t.minutes + ' min</span>' +
        '<button type="button" class="btn btn-small" data-action="timer-adjust" data-step="' + id + '" data-delta="1" aria-label="One minute more">+1</button></div>'
      : '';
    var hint = def.kind === 'background' ? 'It runs while you carry on.'
      : def.kind === 'attend' ? 'Stay at the stove for this one.'
      : def.max > def.min ? 'It rings at ' + def.min + ' min so you can check.' : '';
    return (nudge === s.id ? '<p class="nudge" role="alert">The timer isn\'t running yet. Start it now, or tap the button below again to skip it.</p>' : '') +
      '<p class="timer-label">Timer: ' + h(range) + '</p>' + adjust +
      '<button type="button" class="btn btn-primary" data-action="timer-start" data-step="' + id + '">Start ' + t.minutes + ' min timer</button>' +
      (hint ? '<p class="hint">' + hint + '</p>' : '');
  }
  function renderTimers(now) {
    now = now || Date.now();
    syncAlarm();
    renderStrip(now);
    renderBlocks(now);
  }

  var toastTimer = null;
  // Reminders stay until you tap OK; plain notices go away on their own.
  function showToast(text, ms) {
    var el = $('[data-toast]');
    if (!el) return;
    el.innerHTML = '<span>' + h(text) + '</span><button type="button" class="btn btn-small" data-action="toast-ok">OK</button>';
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = ms ? setTimeout(function () { el.hidden = true; }, ms) : null;
  }

  // ----- Drawing the page from state -----
  function render() {
    body.setAttribute('data-mode', state.view);
    var cur = current();
    stepEls.forEach(function (el, i) { el.classList.toggle('is-current', i === state.step); });
    var pt = $('[data-progress-text]');
    if (pt) pt.textContent = 'Step ' + (state.step + 1) + ' of ' + R.steps.length;
    $$('.segments span').forEach(function (seg, i) {
      seg.className = i === state.step && state.view === 'cook' ? 'now' : state.done[R.steps[i].id] ? 'done' : '';
    });
    var next = R.steps[state.step + 1];
    var nextBtn = $('[data-action="next"]');
    if (nextBtn) {
      nextBtn.textContent = nudge === cur.id ? 'Skip the timer and go on'
        : next ? 'Done, next: ' + next.short : 'Done, finish';
    }
    $$('.cookbar [data-action="back"]').forEach(function (b) { b.disabled = state.step === 0; });

    $$('[data-grid-step]').forEach(function (el) {
      var id = el.getAttribute('data-grid-step');
      var isCur = state.view === 'cook' && id === cur.id;
      var isDone = !!state.done[id] && !isCur;
      el.classList.toggle('is-current', isCur);
      el.classList.toggle('is-done', isDone);
      var st = $('[data-grid-state]', el);
      if (st) st.textContent = isCur ? 'now' : isDone ? 'done' : '';
    });
    var adds = state.view === 'cook' ? cur.adds : [];
    $$('[data-grid-ing]').forEach(function (el) {
      el.classList.toggle('is-adding', adds.indexOf(el.getAttribute('data-grid-ing')) !== -1);
    });
    $$('[data-added]').forEach(function (cb) { cb.checked = !!state.added[cb.getAttribute('data-added')]; });
    $$('[data-have]').forEach(function (cb) { cb.checked = !!state.have[cb.getAttribute('data-have')]; });

    var resume = $('[data-resume]');
    var start = $('[data-action="start"]');
    if (resume && start) {
      if (state.active && state.view === 'overview') {
        resume.innerHTML = '<p>You\'re on <strong>step ' + (state.step + 1) + ' of ' + R.steps.length + '</strong>: ' + h(cur.short) + '.</p>' +
          '<div class="timer-row"><button type="button" class="btn btn-primary" data-action="continue">Continue cooking</button>' +
          '<button type="button" class="btn" data-action="restart">Start over</button></div>';
        resume.hidden = false;
        start.hidden = true;
      } else {
        resume.hidden = true;
        start.hidden = false;
      }
    }
    var note = $('[data-start-note]');
    if (note) {
      note.textContent = !storageOk
        ? 'This browser isn\'t saving your place (private browsing?), so avoid reloading the page.'
        : canWake ? 'Your screen stays on and your place is saved while you cook.'
        : 'Your place is saved while you cook. This browser can\'t keep the screen on, so turn off auto-lock if you can.';
    }
    renderTimers();
    if (wantAwake()) keepAwake(); else releaseAwake();
  }

  function focusCurrent() {
    window.scrollTo(0, 0);
    var target = state.view === 'done' ? $('#done-title') : state.view === 'cook' ? $('.step.is-current .verb') : $('#title');
    if (target) { try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); } }
  }

  // ----- What the buttons do -----
  var actions = {
    start: function () {
      state.active = true; state.view = 'cook'; state.step = 0; state.done = {}; state.added = {}; state.timers = {};
      nudge = null; save(); render(); focusCurrent();
    },
    'continue': function () { state.view = 'cook'; save(); render(); focusCurrent(); },
    overview: function () { state.view = 'overview'; nudge = null; save(); render(); focusCurrent(); },
    restart: function () {
      var have = {};
      state = fresh(); state.have = have; nudge = null; save(); render(); focusCurrent();
    },
    next: function () {
      var cur = current();
      var t = cur.timer ? timerOf(cur.id) : null;
      if (t && t.status === 'idle') {
        if (cur.timer.kind === 'background') {
          startTimer(cur.id);
          showToast(cur.timer.label + ': ' + cur.timer.min + ' min timer started.', 6000);
        } else if (nudge !== cur.id) {
          nudge = cur.id; render();
          var box = $('.step.is-current .timer');
          if (box && box.scrollIntoView) box.scrollIntoView({ block: 'center' });
          return;
        }
      }
      nudge = null;
      state.done[cur.id] = true;
      if (state.step < R.steps.length - 1) state.step++;
      else { state.view = 'done'; state.active = false; }
      save(); render(); focusCurrent();
    },
    back: function () {
      nudge = null;
      if (state.view === 'done') { state.view = 'cook'; state.active = true; delete state.done[current().id]; }
      else if (state.step > 0) { state.step--; delete state.done[current().id]; }
      save(); render(); focusCurrent();
    },
    'toggle-grid': function (btn) {
      var on = !body.classList.contains('show-grid');
      body.classList.toggle('show-grid', on);
      btn.setAttribute('aria-expanded', String(on));
      btn.textContent = on ? 'Hide the grid' : 'Show the whole recipe grid';
    },
    'timer-start': function (btn) { startTimer(btn.getAttribute('data-step')); },
    'timer-adjust': function (btn) {
      var id = btn.getAttribute('data-step');
      var t = timerOf(id);
      t.minutes = Math.min(180, Math.max(1, t.minutes + Number(btn.getAttribute('data-delta'))));
      state.timers[id] = t; save(); render();
    },
    'timer-cancel': function (btn) { delete state.timers[btn.getAttribute('data-step')]; save(); render(); },
    'timer-extend': function (btn) { startTimer(btn.getAttribute('data-step'), Number(btn.getAttribute('data-min'))); },
    'alarm-stop': function (btn) {
      var t = state.timers[btn.getAttribute('data-step')];
      if (t && t.status === 'ringing') t.status = 'over';
      save(); render();
    },
    'toast-ok': function () { var el = $('[data-toast]'); if (el) el.hidden = true; },
  };

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action]');
    if (!btn || !actions[btn.getAttribute('data-action')]) return;
    unlockAudio();
    actions[btn.getAttribute('data-action')](btn, e);
  });
  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.matches('[data-added]')) { state.added[el.getAttribute('data-added')] = el.checked; save(); }
    if (el.matches('[data-have]')) { state.have[el.getAttribute('data-have')] = el.checked; save(); }
  });

  render();
  if (state.view === 'cook') focusCurrent();
  setInterval(tick, 250);
  tick();
})();
