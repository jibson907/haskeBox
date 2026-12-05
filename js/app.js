/* Haske Movement Box – frontend logic (no build step, no keys; talks only to the app's own /api: ask, speak, transcribe). */
(function () {
  'use strict';

  var UI = window.I18N.ui;
  var TILES = window.I18N.tiles;
  var FALLBACKS = window.FALLBACKS || {};
  var LANGS = ['en', 'ha', 'ff'];
  // Speech recognition / synthesis language tags to try, best first.
  var SPEECH_TAGS = { en: ['en-NG', 'en-GB', 'en-US'], ha: ['ha-NG', 'ha'], ff: ['ff-NG', 'ff-SN', 'ff'] };
  var REQUEST_TIMEOUT_MS = 65000; // server tries up to 3 providers x 20 s
  var API = ((window.HASKE_CONFIG && window.HASKE_CONFIG.apiBase) || '').replace(/\/$/, ''); // '' = same address

  var $ = function (sel) { return document.querySelector(sel); };
  var chatEl = $('#chat');
  var statusEl = $('#status');
  var micBtn = $('#micBtn');
  var micLabel = $('#micLabel');
  var micZone = $('#askForm');            // gets the "recording" look while listening
  var presenceEl = $('#presence');
  var askForm = $('#askForm');
  var askInput = $('#askInput');
  var askBtn = $('#askBtn');
  var ring = $('#speakerRing');
  var lgaSelect = $('#lgaSelect');
  var LGA_IDS = (window.I18N.lgas || []).map(function (l) { return l[0]; });

  var state = {
    lang: readStored('haske.lang', 'en'),
    sessionId: readStored('haske.sessionId', null),
    lga: readStored('haske.lga', ''),
    busy: false,
    listening: false,
    recognizer: null,
    speakingBtn: null,
    presence: 'online',
    autoDetect: readStored('haske.autoDetect', '') === '1',
    caps: null,          // GET /api/speech/capabilities (null until loaded or if the server has none)
    speakMode: null,     // 'server' | 'device' while an answer is being read
  };
  if (LANGS.indexOf(state.lang) < 0) state.lang = 'en';
  if (LGA_IDS.indexOf(state.lga) < 0) state.lga = '';
  if (!state.sessionId || !/^[A-Za-z0-9_-]{8,64}$/.test(state.sessionId)) {
    state.sessionId = newSessionId();
    writeStored('haske.sessionId', state.sessionId);
  }
  // The old app's keys are not reused; remove them so no old session id is ever sent.
  try { localStorage.removeItem('binani.sessionId'); localStorage.removeItem('binani.lang'); } catch (e) { /* ignore */ }

  function t(key, lang) { return (UI[lang || state.lang] || UI.en)[key] || UI.en[key] || ''; }

  function readStored(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function writeStored(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function newSessionId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var s = 'web-';
    for (var i = 0; i < 24; i++) s += Math.floor(Math.random() * 36).toString(36);
    return s;
  }

  /* ---------------- Images: graceful placeholders ---------------- */
  function setupImages() {
    document.querySelectorAll('.photo-ring img').forEach(function (img) { // (kept for custom layouts)
      var swap = function () {
        var d = document.createElement('div');
        d.className = 'initials';
        d.setAttribute('role', 'img');
        d.setAttribute('aria-label', img.alt);
        d.textContent = img.getAttribute('data-initials') || '';
        img.replaceWith(d);
      };
      if (img.complete && img.naturalWidth === 0) swap(); else img.addEventListener('error', swap, { once: true });
    });
  }

  /* ---------------- Optional LGA (voluntary; only used for answers about the area and for counts) ---------------- */
  function renderLgas() {
    var current = state.lga;
    lgaSelect.innerHTML = '';
    var none = document.createElement('option');
    none.value = '';
    none.textContent = t('lgaNone');
    lgaSelect.appendChild(none);
    (window.I18N.lgas || []).forEach(function (l) {
      var o = document.createElement('option');
      o.value = l[0];
      o.textContent = l[1];
      lgaSelect.appendChild(o);
    });
    lgaSelect.value = current;
  }
  lgaSelect.addEventListener('change', function () {
    state.lga = LGA_IDS.indexOf(lgaSelect.value) >= 0 ? lgaSelect.value : '';
    writeStored('haske.lga', state.lga);
    setTimeout(function () { lgaBox.open = false; }, 150);
  });
  // The LGA box is a pop-over: close it when tapping anywhere else.
  var lgaBox = $('#lgaBox');
  document.addEventListener('click', function (e) { if (lgaBox.open && !lgaBox.contains(e.target)) lgaBox.open = false; });

  /* ---------------- Language ---------------- */
  function applyLanguage(lang) {
    state.lang = lang;
    writeStored('haske.lang', lang);
    document.documentElement.lang = t('htmlLang');
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) { el.placeholder = t(el.getAttribute('data-i18n-placeholder')); });
    document.querySelectorAll('.lang-btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === lang)); });
    $('#langs').setAttribute('aria-label', t('chooseLanguage'));
    renderTiles();
    renderLgas();
    if (state.listening) setMicLabel(t('tapToStop'));
    // Listen buttons follow the UI language.
    document.querySelectorAll('.listen-btn').forEach(function (b) {
      var paused = b.classList.contains('paused');
      setListenLabel(b, b.classList.contains('playing') || paused, paused);
    });
    document.querySelectorAll('.vn-ctl').forEach(function (b) { b.setAttribute('aria-label', t(b.dataset.key)); b.title = t(b.dataset.key); });
    renderVoiceSettings();
    document.querySelectorAll('.msg-sources-label').forEach(function (el) { el.textContent = t('sources'); });
    var greet = document.getElementById('greeting');
    if (greet) {
      greet.querySelector('.msg-text').textContent = t('greeting'); greet.dataset.lang = lang;
      var gb = greet.querySelector('.listen-btn'); if (gb) gb._audio = null;
      var gt = greet.querySelector('.vn-time'); if (gt) gt.textContent = voiceLength(t('greeting'));
    }
    setPresence(state.presence);
    if (state.listening) askInput.placeholder = t('listening');
  }

  /* ---------------- WhatsApp-like header status: online / typing… / speaking… / listening… ---------------- */
  function setPresence(key) {
    state.presence = key;
    presenceEl.textContent = t(key === 'online' ? 'online' : key);
    presenceEl.classList.toggle('busy', key !== 'online');
  }
  function idlePresence() { setPresence(state.busy ? 'typing' : (state.listening ? 'recording' : 'online')); }

  /* ---------------- Tiles ---------------- */
  function renderTiles() {
    var wrap = $('#tiles');
    wrap.innerHTML = '';
    TILES.forEach(function (tile) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile';
      b.style.setProperty('--tile', tile.color);
      b.dataset.tile = tile.id;
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + tile.icon + '"/></svg><span></span>';
      b.querySelector('span').textContent = tile.label[state.lang] || tile.label.en;
      b.addEventListener('click', function () { ask(tile.q[state.lang] || tile.q.en, tile); });
      wrap.appendChild(b);
    });
    var quick = $('#quick');
    quick.innerHTML = '';
    (window.I18N.quick || []).forEach(function (item) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'quick-btn';
      b.dataset.quick = item.id;
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + item.icon + '"/></svg><span></span>';
      b.querySelector('span').textContent = item.label[state.lang] || item.label.en;
      b.addEventListener('click', function () { ask(item.q[state.lang] || item.q.en, item); });
      quick.appendChild(b);
    });
  }

  /* ---------------- Chat bubbles ---------------- */
  function scrollChat() { chatEl.scrollTop = chatEl.scrollHeight; }

  function clock() {
    var d = new Date();
    return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
  }
  /** Approximate spoken length (about 2.6 words a second), shown like a voice-note duration. */
  function voiceLength(text) {
    var sec = Math.max(2, Math.round(String(text).split(/\s+/).length / 2.6));
    return Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + (sec % 60);
  }
  function metaEl(withTicks) {
    var m = document.createElement('span');
    m.className = 'msg-meta';
    m.textContent = clock();
    if (withTicks) { var k = document.createElement('span'); k.className = 'ticks'; k.textContent = '✓✓'; m.appendChild(k); }
    return m;
  }
  /** Pinned info boxes at the top of the chat (like WhatsApp's notices); they follow the UI language. */
  function addNotice(key, extraClass) {
    var d = document.createElement('div');
    d.className = 'notice' + (extraClass ? ' ' + extraClass : '');
    d.setAttribute('data-i18n', key);
    d.textContent = t(key);
    chatEl.appendChild(d);
  }

  function addUser(text) {
    var d = document.createElement('div');
    d.className = 'msg msg--user';
    var p = document.createElement('span');
    p.className = 'msg-text';
    p.textContent = text;
    d.appendChild(p);
    d.appendChild(metaEl(true));
    chatEl.appendChild(d);
    scrollChat();
    return d;
  }
  function markRead(userEl) { var k = userEl && userEl.querySelector('.ticks'); if (k) k.classList.add('read'); }

  function addThinking() {
    var d = document.createElement('div');
    d.className = 'msg msg--bot msg--thinking';
    d.textContent = t('thinking');
    d.setAttribute('aria-label', t('thinking'));
    chatEl.appendChild(d);
    setPresence('typing');
    scrollChat();
    return d;
  }

  function addBot(text, lang, opts) {
    opts = opts || {};
    var d = document.createElement('div');
    d.className = 'msg msg--bot has-voice' + (opts.offline ? ' offline' : '');
    d.dataset.lang = lang;
    if (opts.id) d.id = opts.id;
    var p = document.createElement('div');
    p.className = 'msg-text';
    p.setAttribute('lang', lang);
    p.textContent = text;
    d.appendChild(p);
    if (opts.note) {
      var n = document.createElement('span');
      n.className = 'msg-note';
      n.textContent = opts.note;
      d.appendChild(n);
    }
    if (opts.sources && opts.sources.length) d.appendChild(sourcesEl(opts.sources));
    // Voice-note row: play button, waveform and spoken length. Phones tap play to hear the answer.
    var voice = document.createElement('div');
    voice.className = 'voice';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'listen-btn';
    setListenLabel(btn, false);
    d._voice = opts.voice || null; // { token } for answers, { ref } for the greeting / saved answers
    btn.addEventListener('click', function () {
      if (state.speakingBtn === btn) { togglePause(btn); return; } // playing -> pause, paused -> resume
      speak(p.textContent, d.dataset.lang, btn, d._voice);
    });
    var replayBtn = ctlButton('replay', function () { speak(p.textContent, d.dataset.lang, btn, d._voice); });
    var stopBtn = ctlButton('stop', function () { stopSpeaking(); });
    var providerEl = document.createElement('span');
    providerEl.className = 'vn-provider';
    var wave = document.createElement('div');
    wave.className = 'wave';
    wave.setAttribute('aria-hidden', 'true');
    var seed = text.length;
    for (var i = 0; i < 30; i++) {
      var bar = document.createElement('i');
      seed = (seed * 9301 + 49297) % 233280;
      bar.style.setProperty('--h', (25 + Math.round((seed / 233280) * 75)) + '%');
      wave.appendChild(bar);
    }
    var len = document.createElement('span');
    len.className = 'vn-time';
    len.textContent = voiceLength(text);
    voice.appendChild(btn);
    voice.appendChild(wave);
    voice.appendChild(len);
    voice.appendChild(replayBtn);
    voice.appendChild(stopBtn);
    voice.appendChild(providerEl);
    d.appendChild(voice);
    d.appendChild(metaEl(false));
    chatEl.appendChild(d);
    scrollChat();
    return { el: d, btn: btn };
  }

  /* Where the answer came from: small links under the answer (only http/https URLs from the server). */
  function sourcesEl(sources) {
    var wrap = document.createElement('div');
    wrap.className = 'msg-sources';
    var label = document.createElement('span');
    label.className = 'msg-sources-label';
    label.textContent = t('sources');
    wrap.appendChild(label);
    sources.slice(0, 3).forEach(function (s) {
      if (!s || typeof s.url !== 'string' || !/^https?:\/\//i.test(s.url)) return;
      var a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = s.publisher || s.title || s.url;
      a.title = s.title || s.url;
      wrap.appendChild(a);
    });
    return wrap;
  }

  function addError(text) {
    var d = document.createElement('div');
    d.className = 'msg msg--error';
    d.setAttribute('role', 'alert');
    d.textContent = text;
    chatEl.appendChild(d);
    scrollChat();
  }

  /** Play button states: idle (▶ Listen), playing (⏸ Pause), paused (▶ Resume). Replay and stop show while active. */
  function setListenLabel(btn, active, paused) {
    var playing = Boolean(active && !paused);
    var label = active ? (paused ? t('resume') : t('pause')) : t('listen');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + (playing ? 'pause' : 'play') + '"/></svg><span class="sr-only"></span>';
    btn.querySelector('span').textContent = label;
    btn.setAttribute('aria-label', label);
    btn.classList.toggle('playing', playing);
    btn.classList.toggle('paused', Boolean(active && paused));
    var bubble = btn.closest ? btn.closest('.msg') : null;
    if (bubble) {
      var grew = Boolean(active) && !bubble.classList.contains('active');
      bubble.classList.toggle('playing', playing); bubble.classList.toggle('active', Boolean(active));
      // Replay / stop appear under the newest answer: keep it fully in view
      if (grew && bubble === chatEl.lastElementChild) scrollChat();
    }
  }
  function ctlButton(key, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'vn-ctl vn-' + key;
    b.dataset.key = key;
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + key + '"/></svg>';
    b.setAttribute('aria-label', t(key));
    b.title = t(key);
    b.addEventListener('click', onClick);
    return b;
  }
  /** Small line under the voice note: which voice read it (Azure Ezinne, Gemini, device …). */
  function showVoiceProvider(btn, provider) {
    var bubble = btn && btn.closest ? btn.closest('.msg') : null;
    var el = bubble && bubble.querySelector('.vn-provider');
    if (!el) return;
    var name = provider === 'device' ? t('deviceVoice')
      : provider === 'azure' ? 'Ezinne · Azure'
      : provider === 'gemini' ? 'Gemini' : provider === 'recordings' ? '🎙' : provider || '';
    el.textContent = name ? t('voiceBy').replace('{name}', name) : '';
  }

  /* ---------------- Asking ---------------- */
  function setBusy(b) {
    state.busy = b;
    askBtn.disabled = b;
    document.querySelectorAll('.tile, .quick-btn').forEach(function (x) { x.disabled = b; });
  }

  function fallbackFor(tile, lang) {
    var f = FALLBACKS[tile.id];
    if (f && f[lang]) return f[lang];
    var g = FALLBACKS._generic || {};
    var tpl = g[lang] || g.en || '';
    return tpl.replace('{topic}', tile.label[lang] || tile.label.en);
  }

  function errorText(status, serverError) {
    if (status === 429) return t('errorRate');
    if (status === 400 && /too long/i.test(serverError || '')) return t('errorTooLong');
    if (status === 0) return t('errorNetwork');
    return t('errorBusy');
  }

  function ask(text, tile) {
    text = (text || '').replace(/\s+/g, ' ').trim();
    if (!text || state.busy) return;
    if (text.length > 500) { addError(t('errorTooLong')); return; }
    stopSpeaking();
    stopListening();
    setBusy(true);
    statusEl.textContent = '';
    var userEl = addUser(text);
    var thinking = addThinking();
    var lang = state.lang;

    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, REQUEST_TIMEOUT_MS);

    fetch(API + '/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: state.sessionId, message: text, language: lang, lga: state.lga || undefined }),
      signal: ctrl ? ctrl.signal : undefined,
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) { return { status: res.status, body: body }; });
      }, function () { return { status: 0, body: {} }; })
      .then(function (r) {
        clearTimeout(timer);
        thinking.remove();
        markRead(userEl);
        if (r.status === 200 && r.body && r.body.answer) {
          if (r.body.sessionId) { state.sessionId = r.body.sessionId; writeStored('haske.sessionId', state.sessionId); }
          var answerLang = LANGS.indexOf(r.body.lang) >= 0 ? r.body.lang : lang;
          var voiceRef = r.body.voiceToken ? { token: r.body.voiceToken } : null;
          var m = addBot(r.body.answer, answerLang, { sources: Array.isArray(r.body.sources) ? r.body.sources : [], voice: voiceRef });
          speak(r.body.answer, answerLang, m.btn, voiceRef);
          return;
        }
        if (tile) {
          var fb = fallbackFor(tile, lang);
          var fbRef = FALLBACKS[tile.id] && FALLBACKS[tile.id][lang] ? { ref: 'fallback:' + tile.id } : null;
          var fm = addBot(fb, lang, { offline: true, note: t('offlineNote'), voice: fbRef });
          speak(fb, lang, fm.btn, fbRef);
          return;
        }
        addError(errorText(r.status, r.body && r.body.error));
      })
      .finally(function () { setBusy(false); if (state.presence === 'typing') idlePresence(); });
  }

  askForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = askInput.value;
    askInput.value = '';
    syncSendButton();
    ask(q, null);
  });
  // Like WhatsApp: a mic button while the box is empty, a send button once something is typed.
  function syncSendButton() { askForm.classList.toggle('has-text', !state.listening && askInput.value.trim() !== ''); }
  askInput.addEventListener('input', syncSendButton);

  /* ---------------- Speech output (read aloud) ----------------
   * Only the natural server voices are used: Ezinne (Azure, Nigerian English) for English, Gemini for Hausa and
   * Fulfulde. The phone's own voice is never used. When a voice is busy (free-tier limits), the app waits and tries
   * again by itself, and says so; it never switches to another voice.
   */
  var EN_VOICE = 'en-NG-EzinneNeural';
  var speakToken = 0;
  var VOICE_MAX_WAIT_MS = 90000; // give up (with a message) if a busy voice is still busy after this long

  /** Call inside a tap/click: lets the browser play speech later (after the answer arrives). */
  /* Natural voices (Hausa, Fulfulde, English) come from the server as audio and play in this one element.
   * Phones only let a page play sound after a tap, so the first tap plays a tiny silent clip in it. */
  var audioEl = new Audio();
  audioEl.preload = 'auto';
  function silentWavUrl() {
    var b = new ArrayBuffer(44 + 800); var v = new DataView(b);
    var w = function (o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + 800, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, 800, true);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  var audioUnlocked = false;
  function unlockSpeech() {
    if (!audioUnlocked && window.URL && URL.createObjectURL) {
      audioUnlocked = true;
      try { audioEl.src = silentWavUrl(); var pr = audioEl.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) { /* ignore */ }
    }
  }
  /* Auto-play on phones: sound is unlocked by the user's first touch (touchend counts on iOS, click elsewhere).
   * If a phone still refuses to start an answer, it starts at the user's next touch anywhere on the screen,
   * so nobody has to find the play button. */
  var pendingPlay = null;
  function playOnNextTouch(fn) {
    pendingPlay = fn;
    statusEl.textContent = t('tapAnywhere');
  }
  function onUserGesture(e) {
    unlockSpeech();
    if (!pendingPlay) return;
    var target = e && e.target && e.target.closest ? e.target : null;
    // Taps that start something else (voice controls, mic, send, language, topics) handle sound themselves.
    if (target && target.closest('.listen-btn, .vn-ctl, #askForm, .lang-btn, .tile, .quick-btn, #lgaBox')) { pendingPlay = null; return; }
    var fn = pendingPlay;
    pendingPlay = null;
    if (statusEl.textContent === t('tapAnywhere')) statusEl.textContent = '';
    fn();
  }
  document.addEventListener('touchend', onUserGesture, true);
  document.addEventListener('click', onUserGesture, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter') onUserGesture(e); }, true);

  /**
   * Read an answer aloud in its own language with the natural server voice (never the phone's voice).
   * A busy voice is retried automatically; if it stays unavailable, the user is told and can tap play again.
   */
  function speak(text, lang, btn, voiceRef) {
    stopSpeaking();
    var token = ++speakToken;
    state.speakingBtn = btn || null;
    if (btn) setListenLabel(btn, true);
    ring.classList.add('speaking');
    if (!voiceRef || !window.fetch || !window.URL) { voiceUnavailable(btn, token); return; }
    setPresence('preparing');
    playServerVoice(text, lang, btn, voiceRef, token).catch(function () { voiceUnavailable(btn, token); });
  }

  function voiceUnavailable(btn, token) {
    if (token !== speakToken) return;
    statusEl.textContent = t('voiceUnavailable');
    finishSpeaking(btn);
  }

  /* Long answers come in parts: part 0 starts playing at once and the next part is fetched while it plays.
   * Fetched parts are kept on the play button, so replaying costs nothing. */
  function fetchVoicePart(text, lang, btn, voiceRef, i) {
    var voiceId = lang === 'en' ? EN_VOICE : '';
    if (btn && btn._audio && btn._audio.voice !== voiceId) btn._audio = null; // another voice was chosen: fetch again
    var fresh = { urls: [], parts: null, pending: [], voice: voiceId, provider: null };
    var store = btn ? (btn._audio = btn._audio || fresh) : fresh;
    if (store.urls[i]) return Promise.resolve({ url: store.urls[i], parts: store.parts, provider: store.provider });
    if (store.pending[i]) return store.pending[i];
    var body = voiceRef.ref ? { lang: lang, ref: voiceRef.ref, part: i } : { lang: lang, text: text, token: voiceRef.token, part: i };
    if (voiceId) body.voice = voiceId;
    var onWait = function () { if (btn && state.speakingBtn === btn) { statusEl.textContent = t('voiceBusy'); setPresence('preparing'); } };
    store.pending[i] = requestVoice(body, Date.now(), false, onWait)
      .then(function (res) {
        store.parts = parseInt(res.headers.get('X-Voice-Parts') || '1', 10) || 1;
        store.provider = res.headers.get('X-Voice-Provider') || store.provider;
        return res.blob();
      })
      .then(function (blob) {
        store.urls[i] = URL.createObjectURL(blob);
        store.pending[i] = null;
        return { url: store.urls[i], parts: store.parts, provider: store.provider };
      }, function (err) { store.pending[i] = null; throw err; });
    return store.pending[i];
  }

  /* One voice request with a time limit. A dropped connection is tried once more. A busy voice (503) is asked
   * again after the time the server suggests (3-20 s), for up to VOICE_MAX_WAIT_MS, instead of using another voice. */
  var VOICE_TIMEOUT_MS = 30000;
  function requestVoice(body, startedAt, netRetried, onWait) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, VOICE_TIMEOUT_MS);
    var again = function (retried) { return requestVoice(body, startedAt, retried, onWait); };
    return fetch(API + '/api/speak', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl ? ctrl.signal : undefined,
    }).then(function (res) {
      clearTimeout(timer);
      if (res.ok) return res;
      if (res.status === 503 || res.status === 429) {
        var wait = Math.min(20, Math.max(3, parseInt(res.headers.get('Retry-After') || '5', 10) || 5));
        if (Date.now() - startedAt + wait * 1000 > VOICE_MAX_WAIT_MS) throw new Error('voice busy');
        if (onWait) onWait(wait);
        return new Promise(function (r) { setTimeout(r, wait * 1000); }).then(function () { return again(netRetried); });
      }
      if (res.status >= 500 && !netRetried) return again(true);
      throw new Error('voice ' + res.status);
    }, function (err) {
      clearTimeout(timer);
      if (!netRetried) return again(true); // network drop or timeout: one more try
      throw err;
    });
  }

  function playServerVoice(text, lang, btn, voiceRef, token) {
    var playedAny = false;
    function playPart(i) {
      return fetchVoicePart(text, lang, btn, voiceRef, i).then(function (got) {
        if (token !== speakToken) return;
        if (i + 1 < got.parts) fetchVoicePart(text, lang, btn, voiceRef, i + 1).catch(function () {}); // prepare the next part
        return new Promise(function (resolve, reject) {
          audioEl.onended = function () {
            if (token !== speakToken) { resolve(); return; }
            if (i + 1 < got.parts) {
              playPart(i + 1).then(resolve, function () { voiceUnavailable(btn, token); resolve(); }); // a later part failed
            } else { finishSpeaking(btn); resolve(); }
          };
          audioEl.onerror = function () { reject(new Error('audio error')); };
          audioEl.src = got.url;
          state.speakMode = 'server';
          if (i === 0) showVoiceProvider(btn, got.provider);
          if (statusEl.textContent === t('voiceBusy')) statusEl.textContent = '';
          var pr = audioEl.play();
          playedAny = true;
          if (btn && btn.classList.contains('paused')) { audioEl.pause(); } else setPresence('speaking'); // paused while it was loading
          if (pr && pr.catch) {
            pr.catch(function (err) {
              // Autoplay refused (no tap yet on this phone): keep the play button ready instead of the device voice.
              if (err && err.name === 'NotAllowedError') {
                // The phone refused to start sound without a fresh touch: it starts at the next touch anywhere.
                if (btn) setListenLabel(btn, true, true);
                playOnNextTouch(function () {
                  if (token !== speakToken) return;
                  if (btn) setListenLabel(btn, true, false);
                  setPresence('speaking');
                  var again = audioEl.play();
                  if (again && again.catch) again.catch(function () { finishSpeaking(btn); resolve(); });
                });
              }
              else reject(err);
            });
          }
        });
      });
    }
    return playPart(0).catch(function (err) {
      if (playedAny) { voiceUnavailable(btn, token); return; } // a later part failed after the first one played
      throw err;
    });
  }

  /** Pause or resume the answer being read. */
  function togglePause(btn) {
    var paused = btn.classList.contains('paused');
    try { if (paused) { var pr = audioEl.play(); if (pr && pr.catch) pr.catch(function () {}); } else audioEl.pause(); } catch (e) { /* ignore */ }
    setListenLabel(btn, true, !paused);
    ring.classList.toggle('speaking', paused);
    setPresence(paused ? 'speaking' : (state.busy ? 'typing' : 'online'));
  }

  function finishSpeaking(btn) {
    state.speakMode = null;
    ring.classList.remove('speaking');
    if (state.presence === 'speaking') idlePresence();
    if (btn) setListenLabel(btn, false);
    if (state.speakingBtn === btn) state.speakingBtn = null;
  }

  function stopSpeaking() {
    speakToken++;
    pendingPlay = null;
    try { if (!audioEl.paused) audioEl.pause(); } catch (e) { /* ignore */ }
    state.speakMode = null;
    if (state.speakingBtn) setListenLabel(state.speakingBtn, false);
    state.speakingBtn = null;
    ring.classList.remove('speaking');
    if (state.presence === 'speaking') idlePresence();
  }

  /* ---------------- Speech input (microphone) ---------------- */
  var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  function setMicLabel(text) { micLabel.textContent = text; }

  function setListening(on) {
    state.listening = on;
    micBtn.classList.toggle('listening', on);
    micZone.classList.toggle('recording', on);
    micBtn.setAttribute('aria-pressed', String(on));
    micBtn.setAttribute('aria-label', on ? t('tapToStop') : t('tapToSpeak'));
    setMicLabel(on ? t('tapToStop') : t('tapToSpeak'));
    askInput.placeholder = on ? t('listening') : t('placeholder');
    if (on) { statusEl.textContent = ''; setPresence('recording'); } else if (state.presence === 'recording') idlePresence();
    syncSendButton();
  }

  function stopListening() {
    if (rec) finishRecording(false);
    if (state.recognizer) { try { state.recognizer.abort(); } catch (e) { /* ignore */ } }
    state.recognizer = null;
    if (state.listening) setListening(false);
  }

  /* Try each language tag in turn; if the device supports none, listen in English. */
  function startListening(tags, tagIndex) {
    var r = new Recognition();
    r.lang = tags[tagIndex];
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.continuous = false;
    state.recognizer = r;
    var finalText = '';
    var retried = false;

    r.onresult = function (e) {
      var interim = '';
      for (var i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
        else interim += e.results[i][0].transcript;
      }
      askInput.value = (finalText + ' ' + interim).trim();
    };
    r.onerror = function (e) {
      if (e.error === 'language-not-supported' && !retried) {
        retried = true;
        state.recognizer = null;
        setTimeout(function () {
          if (tagIndex + 1 < tags.length) startListening(tags, tagIndex + 1);
          else if (tags !== SPEECH_TAGS.en) { startListening(SPEECH_TAGS.en, 0); statusEl.textContent = t('micLangFallback'); } // after: starting clears the status line
          else { setListening(false); statusEl.textContent = t('micUnsupported'); }
        }, 50);
        return;
      }
      setListening(false);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') statusEl.textContent = t('micDenied');
      else if (e.error === 'no-speech') statusEl.textContent = t('micNoSpeech');
      else if (e.error === 'network') statusEl.textContent = t('errorNetwork');
      else if (e.error !== 'aborted') statusEl.textContent = t('micNoSpeech');
    };
    r.onend = function () {
      if (state.recognizer !== r) return; // replaced by a retry
      state.recognizer = null;
      setListening(false);
      var q = (finalText || askInput.value).trim();
      askInput.value = '';
      syncSendButton();
      if (q) { statusEl.textContent = ''; ask(q, null); }
    };
    try { r.start(); setListening(true); } catch (err) { setListening(false); statusEl.textContent = t('micUnsupported'); }
  }

  /* ---------------- Speech input: record here, recognise on the server ----------------
   * The voice is recorded in the browser as WAV (16 kHz mono, works the same on Android, iOS and desktop) and sent to
   * /api/transcribe in the selected language, or with auto-detection. The server picks the recogniser: Azure for
   * Nigerian English, Gemini (then Whisper) for Hausa, Gemini for Fulfulde. Recording stops by itself after a short
   * pause, after 30 s, or on a second tap. The browser's own recogniser is only the fallback.
   */
  var AC = window.AudioContext || window.webkitAudioContext;
  var canRecord = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && AC && window.fetch && window.Blob);
  var MAX_REC_MS = 30000;
  var SILENCE_MS = 1600;
  var NO_SPEECH_MS = 7000;
  var TARGET_RATE = 16000;
  var rec = null;

  function startRecording() {
    var ctx;
    try { ctx = new AC(); } catch (e) { fallbackListen(); return; }
    if (ctx.resume) { try { ctx.resume(); } catch (e) { /* ignore */ } } // iOS: must start inside the tap
    var r = { ctx: ctx, chunks: [], heard: false, started: Date.now(), lastLoud: 0, noise: 0, stream: null, proc: null, src: null, done: false };
    rec = r;
    setListening(true);
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
      .then(function (stream) {
        if (r.done) { stream.getTracks().forEach(function (tr) { tr.stop(); }); return; }
        r.stream = stream;
        r.started = Date.now();
        r.src = ctx.createMediaStreamSource(stream);
        r.proc = ctx.createScriptProcessor(4096, 1, 1);
        r.proc.onaudioprocess = function (e) {
          if (r.done) return;
          var d = e.inputBuffer.getChannelData(0);
          r.chunks.push(new Float32Array(d));
          var sum = 0;
          for (var i = 0; i < d.length; i += 4) sum += d[i] * d[i];
          var rms = Math.sqrt(sum / Math.max(1, d.length / 4));
          var now = Date.now();
          // Background level from the first moment, ignoring anything loud (the user may start talking at once).
          if (now - r.started < 300 && rms < 0.03) r.noise = Math.max(r.noise, rms);
          var threshold = Math.min(0.06, Math.max(0.015, r.noise * 2.5));
          micBtn.style.setProperty('--level', Math.min(1, rms * 12).toFixed(2));
          if (rms > threshold) { r.heard = true; r.lastLoud = now; }
          if (r.heard && now - r.lastLoud > SILENCE_MS) finishRecording(true);
          else if (!r.heard && now - r.started > NO_SPEECH_MS) finishRecording(true);
          else if (now - r.started > MAX_REC_MS) { finishRecording(true); statusEl.textContent = t('micTooLong'); }
        };
        r.src.connect(r.proc);
        r.proc.connect(ctx.destination); // needed for the processor to run; it outputs silence
      }, function (err) {
        r.done = true;
        if (rec === r) rec = null;
        cleanupRecording(r);
        setListening(false);
        var denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError' || err.name === 'PermissionDeniedError');
        statusEl.textContent = denied ? t('micDenied') : t('micUnsupported');
      });
  }

  function cleanupRecording(r) {
    try { if (r.proc) { r.proc.onaudioprocess = null; r.proc.disconnect(); } } catch (e) { /* ignore */ }
    try { if (r.src) r.src.disconnect(); } catch (e) { /* ignore */ }
    if (r.stream) r.stream.getTracks().forEach(function (tr) { tr.stop(); });
    try { if (r.ctx && r.ctx.close) r.ctx.close(); } catch (e) { /* ignore */ }
    micBtn.style.removeProperty('--level');
  }

  function finishRecording(send) {
    var r = rec;
    if (!r || r.done) return;
    r.done = true;
    rec = null;
    var rate = r.ctx.sampleRate;
    cleanupRecording(r);
    setListening(false);
    if (!send) return;
    if (!r.heard || !r.chunks.length) { statusEl.textContent = t('micNoSpeech'); return; }
    sendRecording(encodeWav(r.chunks, rate));
  }

  /** Float32 chunks at the device rate -> 16-bit mono WAV at 16 kHz (averaging = simple low-pass). */
  function encodeWav(chunks, inRate) {
    var total = 0;
    chunks.forEach(function (c) { total += c.length; });
    var flat = new Float32Array(total);
    var o = 0;
    chunks.forEach(function (c) { flat.set(c, o); o += c.length; });
    var ratio = inRate / TARGET_RATE;
    var outLen = Math.floor(total / ratio);
    var buf = new ArrayBuffer(44 + outLen * 2);
    var v = new DataView(buf);
    var w = function (off, str) { for (var k = 0; k < str.length; k++) v.setUint8(off + k, str.charCodeAt(k)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + outLen * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, TARGET_RATE, true);
    v.setUint32(28, TARGET_RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, outLen * 2, true);
    for (var i = 0; i < outLen; i++) {
      var start = Math.floor(i * ratio);
      var end = Math.min(total, Math.floor((i + 1) * ratio));
      var x;
      if (end <= start) x = flat[Math.min(total - 1, start)];
      else { var sum = 0; for (var j = start; j < end; j++) sum += flat[j]; x = sum / (end - start); }
      x = Math.max(-1, Math.min(1, x));
      v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    }
    return new Blob([buf], { type: 'audio/wav' });
  }

  function sendRecording(blob) {
    var lang = state.lang;
    var mode = state.autoDetect ? 'auto' : lang;
    micZone.classList.add('transcribing');
    setPresence('transcribing');
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 45000);
    fetch(API + '/api/transcribe?lang=' + mode + '&fallback=' + lang, {
      method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: blob, signal: ctrl ? ctrl.signal : undefined,
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (b) { return { status: res.status, body: b }; });
      }, function () { return { status: 0, body: {} }; })
      .then(function (r) {
        clearTimeout(timer);
        micZone.classList.remove('transcribing');
        if (state.presence === 'transcribing') idlePresence();
        if (r.status === 200 && r.body.text) {
          var heard = LANGS.indexOf(r.body.lang) >= 0 ? r.body.lang : lang;
          var switched = r.body.detected && heard !== state.lang && r.body.detection && r.body.detection.reliable;
          if (switched) applyLanguage(heard);
          ask(r.body.text, null); // shows the transcript as the user's message, then answers in the same language
          if (switched) statusEl.textContent = t('detectedSwitch').split('{lang}').join((t('langNames') || {})[heard] || heard);
          return;
        }
        if (r.status === 422) statusEl.textContent = t('micNoSpeech');
        else if (r.status === 429) statusEl.textContent = t('errorRate');
        else if (r.status === 0) statusEl.textContent = t('errorNetwork');
        else {
          if (r.status === 404) state.caps = { noServer: true }; // older server without /api/transcribe: use the browser
          statusEl.textContent = t('sttBusy');
        }
      });
  }

  /** The browser's own recogniser (Chrome/Edge/Safari): only when recording here is impossible. */
  function fallbackListen() {
    if (!Recognition) {
      statusEl.textContent = t('micUnsupported');
      askInput.focus();
      return;
    }
    startListening(SPEECH_TAGS[state.lang], 0);
  }

  function serverRecognition() {
    if (!canRecord) return false;
    // Only when the server says it can recognise speech (an older server, or no answer: the browser's recogniser).
    if (!state.caps || !state.caps.languages) return false;
    if (state.autoDetect) return true;
    return capStatus(state.lang, 'speechRecognition') !== 'unavailable';
  }

  micBtn.addEventListener('click', function () {
    if (state.listening) { // second tap: stop and send what we have
      if (rec) { finishRecording(true); return; }
      if (state.recognizer) { try { state.recognizer.stop(); } catch (e) { /* ignore */ } }
      return;
    }
    if (micZone.classList.contains('transcribing')) return;
    stopSpeaking();
    statusEl.textContent = '';
    if (serverRecognition()) { startRecording(); return; }
    fallbackListen();
  });

  /* ---------------- Voice settings (⋮ menu): English voice, automatic language detection ---------------- */
  var autoDetectBox = $('#autoDetect');

  function capStatus(lang, part) {
    var c = state.caps && state.caps.languages && state.caps.languages[lang];
    if (!c) return 'unknown';
    return part ? (c[part] && c[part].status) || 'unknown' : c.overall;
  }
  function renderVoiceSettings() {
    if (!autoDetectBox) return;
    autoDetectBox.checked = state.autoDetect;
    var cap = $('#voiceCap');
    if (cap) cap.textContent = state.lang !== 'en' && capStatus(state.lang) !== 'supported' && capStatus(state.lang) !== 'unknown' ? t('capNote_' + state.lang) : '';
  }

  function setupVoiceSettings() {
    if (!autoDetectBox) return;
    autoDetectBox.addEventListener('change', function () { state.autoDetect = autoDetectBox.checked; writeStored('haske.autoDetect', state.autoDetect ? '1' : ''); });
  }

  /** What the server can do per language (honest statuses). English is always read by Ezinne. */
  function loadSpeechInfo() {
    if (!window.fetch) return;
    fetch(API + '/api/speech/capabilities').then(function (r) { return r.ok ? r.json() : null; }).then(function (c) {
      if (c) { state.caps = c; renderVoiceSettings(); }
    }).catch(function () { /* older server: browser recognition is used */ });
  }


  /* ---------------- Start ---------------- */
  document.querySelectorAll('.lang-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      stopSpeaking(); stopListening(); applyLanguage(b.dataset.lang);
      // Be honest about voices that are still being checked (Hausa) or experimental (Fulfulde).
      if (b.dataset.lang !== 'en' && capStatus(b.dataset.lang) !== 'supported' && capStatus(b.dataset.lang) !== 'unknown') statusEl.textContent = t('capNote_' + b.dataset.lang);
    });
  });

  setupImages();
  addNotice('banner');
  addNotice('footer', 'notice--blue');
  addBot(t('greeting'), state.lang, { id: 'greeting', voice: { ref: 'greeting' } });
  setupVoiceSettings();
  applyLanguage(state.lang);
  loadSpeechInfo();
})();
