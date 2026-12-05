/* Haske Movement Box – admin dashboard (plain JS, no build step). All text is inserted with textContent. */
(function () {
  'use strict';

  var $ = function (s, root) { return (root || document).querySelector(s); };
  var $$ = function (s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); };
  var state = { admin: null, meta: null, view: 'overview', trendUnit: 'day' };
  // Always the dashboard's own address: the sign-in cookie only works there (server.js or vercel.json forward /api).
  var API = '/api/admin';

  /* ------------------------------------------------ helpers ------------------------------------------------ */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.keys(v).forEach(function (d) { el.dataset[d] = v[d]; });
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      (Array.isArray(c) ? c : [c]).forEach(function (x) {
        if (x === null || x === undefined || x === false) return;
        el.appendChild(typeof x === 'string' || typeof x === 'number' ? document.createTextNode(String(x)) : x);
      });
    }
    return el;
  }
  function api(method, url, body) {
    var opt = { method: method, credentials: 'same-origin', headers: { 'X-Admin-Request': '1' } };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(API + url, opt).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (b) {
        if (res.status === 401 && url !== '/login') { showLogin(); }
        if (!res.ok) { var e = new Error(b.error || ('HTTP ' + res.status)); e.status = res.status; e.body = b; throw e; }
        return b;
      });
    });
  }
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  function fail(err) { toast(err.message || String(err)); }
  var nf = new Intl.NumberFormat('en-NG');
  function num(n) { return n === null || n === undefined ? '–' : nf.format(Math.round(n)); }
  function pct(x) { return (Math.round(x * 1000) / 10) + '%'; }
  function dateStr(d) { return d ? new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '–'; }
  function pillarName(id) { return (state.meta && state.meta.pillars[id] && state.meta.pillars[id].en) || id || '–'; }
  function topicName(id) { return (state.meta && state.meta.topics[id] && state.meta.topics[id].en) || id; }
  function lgaName(id) { var l = state.meta && state.meta.lgas.find(function (x) { return x.id === id; }); return l ? l.name : id; }
  var LANG = { en: 'English', ha: 'Hausa', ff: 'Fulfulde', null: 'Unknown', undefined: 'Unknown' };
  function badge(s) { return h('span', { class: 'badge ' + (s || ''), text: (s || '–').replace(/_/g, ' ') }); }
  function isApprover() { return state.admin && state.admin.role === 'approver'; }

  /* tooltip */
  var tip = $('#tip');
  function showTip(e, nodes) {
    tip.innerHTML = ''; (Array.isArray(nodes) ? nodes : [nodes]).forEach(function (n) { tip.appendChild(typeof n === 'string' ? document.createTextNode(n) : n); });
    tip.hidden = false;
    var x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
    var y = Math.min(e.clientY + 14, window.innerHeight - tip.offsetHeight - 8);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function hideTip() { tip.hidden = true; }

  /* ------------------------------------------------ charts ------------------------------------------------ */
  /** Horizontal bars, one hue, values labelled, per-bar hover, plus a table view. rows: [{label, value, extra}] */
  function hbarCard(title, rows, opts) {
    opts = opts || {};
    var card = h('div', { class: 'card' }, h('div', { class: 'chart-head' }, h('h2', { text: title }), opts.right || null));
    if (!rows.length) { card.appendChild(h('p', { class: 'empty', text: opts.empty || 'No data for these filters yet.' })); return card; }
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; })) || 1;
    var total = opts.total || rows.reduce(function (a, r) { return a + r.value; }, 0);
    var grid = h('div', { class: 'hbars', role: 'img', 'aria-label': title });
    rows.forEach(function (r) {
      var fill = h('div', { class: 'fill' });
      fill.style.width = Math.max(0.5, (r.value / max) * 100) + '%';
      var track = h('div', { class: 'track hit' }, fill);
      var tipNodes = [h('div', { text: r.label }), h('div', null, h('b', { text: num(r.value) }), ' · ' + pct(r.value / (total || 1)) + (r.extra ? ' · ' + r.extra : ''))];
      [track].forEach(function (el) {
        el.addEventListener('mousemove', function (e) { showTip(e, tipNodes); });
        el.addEventListener('mouseleave', hideTip);
      });
      grid.appendChild(h('div', { class: 'lbl', title: r.label, text: r.label }));
      grid.appendChild(track);
      grid.appendChild(h('div', { class: 'val', text: num(r.value) }));
    });
    card.appendChild(grid);
    card.appendChild(tableView([opts.col || 'Item', 'Count', 'Share'], rows.map(function (r) { return [r.label, num(r.value), pct(r.value / (total || 1))]; })));
    return card;
  }

  function tableView(head, rows) {
    return h('details', { class: 'table-view' }, h('summary', { text: 'Show table' }),
      h('table', { class: 'data' }, h('thead', null, h('tr', null, head.map(function (c) { return h('th', { text: c }); }))),
        h('tbody', null, rows.map(function (r) { return h('tr', null, r.map(function (c, i) { return h('td', { class: i ? 'num' : null, text: c }); })); }))));
  }

  /** Single-series line with wash, end dot, crosshair + tooltip. points: [{period, questions, conversations}] */
  function lineCard(points, unit, width) {
    var seg = h('div', { class: 'seg' }, ['day', 'week', 'month'].map(function (u) {
      return h('button', { type: 'button', class: u === unit ? 'on' : null, text: u === 'day' ? 'Daily' : u === 'week' ? 'Weekly' : 'Monthly',
        onclick: function () { state.trendUnit = u; renderTrend(); } });
    }));
    var card = h('div', { class: 'card', id: 'trendCard' }, h('div', { class: 'chart-head' }, h('h2', { text: 'Questions over time' }), seg));
    if (!points.length) { card.appendChild(h('p', { class: 'empty', text: 'No activity for these filters yet.' })); return card; }
    var W = Math.max(320, Math.round(width || 640)); var H = 220; var L = 40; var R = 14; var T = 12; var B = 28;
    var max = Math.max.apply(null, points.map(function (p) { return p.questions; })) || 1;
    var niceMax = Math.ceil(max / 4) * 4; // four whole-number gridline steps
    var x = function (i) { return points.length === 1 ? (L + (W - L - R) / 2) : L + i * (W - L - R) / (points.length - 1); };
    var y = function (v) { return T + (H - T - B) * (1 - v / niceMax); };
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'line-svg'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Questions per ' + unit);
    function s(tag, attrs, text) { var e = document.createElementNS(NS, tag); Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); if (text !== undefined) e.textContent = text; svg.appendChild(e); return e; }
    for (var g = 0; g <= 4; g++) {
      var v = niceMax * g / 4; var gy = y(v);
      s('line', { x1: L, x2: W - R, y1: gy, y2: gy, class: 'grid-line' });
      s('text', { x: L - 6, y: gy + 4, 'text-anchor': 'end', class: 'axis-text' }, num(v));
    }
    var fmt = function (p) { var d = new Date(p.period); return unit === 'month' ? d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
    var step = Math.ceil(points.length / 8);
    points.forEach(function (p, i) { if (i % step === 0 || i === points.length - 1) s('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', class: 'axis-text' }, fmt(p)); });
    var d = points.map(function (p, i) { return (i ? 'L' : 'M') + x(i) + ' ' + y(p.questions); }).join(' ');
    if (points.length > 1) s('path', { d: d + ' L' + x(points.length - 1) + ' ' + y(0) + ' L' + x(0) + ' ' + y(0) + ' Z', class: 'wash' });
    s('path', { d: d, class: 'series' });
    var last = points[points.length - 1];
    s('circle', { cx: x(points.length - 1), cy: y(last.questions), r: 4, class: 'dot' });
    var cross = s('line', { x1: 0, x2: 0, y1: T, y2: H - B, class: 'cross', visibility: 'hidden' });
    var hover = s('circle', { cx: 0, cy: 0, r: 4, class: 'dot', visibility: 'hidden' });
    var hit = s('rect', { x: L, y: T, width: W - L - R, height: H - T - B, fill: 'transparent' });
    hit.addEventListener('mousemove', function (e) {
      var box = svg.getBoundingClientRect(); var px = (e.clientX - box.left) * W / box.width;
      var i = points.length === 1 ? 0 : Math.round((px - L) / ((W - L - R) / (points.length - 1)));
      i = Math.max(0, Math.min(points.length - 1, i)); var p = points[i];
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
      hover.setAttribute('cx', x(i)); hover.setAttribute('cy', y(p.questions)); hover.setAttribute('visibility', 'visible');
      showTip(e, [h('div', { text: fmt(p) }), h('div', null, h('b', { text: num(p.questions) }), ' questions'), h('div', { text: num(p.conversations) + ' conversations · ' + num(p.unanswered) + ' unanswered' })]);
    });
    hit.addEventListener('mouseleave', function () { cross.setAttribute('visibility', 'hidden'); hover.setAttribute('visibility', 'hidden'); hideTip(); });
    card.appendChild(svg);
    card.appendChild(tableView(['Period', 'Questions', 'Conversations', 'Unanswered'], points.map(function (p) { return [fmt(p), num(p.questions), num(p.conversations), num(p.unanswered)]; })));
    return card;
  }

  /* ------------------------------------------------ session ------------------------------------------------ */
  function showLogin() {
    state.admin = null;
    $('#login').hidden = false; $('#nav').hidden = true; $('#who').hidden = true; $('#filters').hidden = true;
    $$('.view').forEach(function (v) { v.hidden = true; });
  }
  $('#loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    $('#loginError').textContent = '';
    api('POST', '/login', { username: f.username.value, password: f.password.value })
      .then(function (b) { f.password.value = ''; start(b.admin); })
      .catch(function (err) { $('#loginError').textContent = err.message; });
  });
  $('#logout').addEventListener('click', function () { api('POST', '/logout', {}).finally(showLogin); });

  function start(admin) {
    state.admin = admin;
    $('#login').hidden = true; $('#nav').hidden = false; $('#who').hidden = false;
    $('#whoName').textContent = admin.displayName + ' (' + admin.role + ')';
    api('GET', '/meta').then(function (meta) {
      state.meta = meta;
      var ps = $('#filters [name=pillar]'); var ls = $('#filters [name=lga]');
      if (ps.options.length === 1) {
        Object.keys(meta.pillars).forEach(function (k) { ps.appendChild(h('option', { value: k, text: meta.pillars[k].en })); });
        meta.lgas.forEach(function (l) { ls.appendChild(h('option', { value: l.id, text: l.name })); });
      }
      show(state.view);
      refreshReviewCount();
    }).catch(fail);
  }

  /* ------------------------------------------------ navigation ------------------------------------------------ */
  $$('#nav button').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.view); }); });
  function show(view) {
    state.view = view;
    $$('#nav button').forEach(function (b) { b.classList.toggle('active', b.dataset.view === view); });
    var act = $('#nav button.active'); // phones: the menu scrolls sideways, keep the open screen's item visible
    if (act && act.scrollIntoView) { try { act.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* old browsers */ } }
    $$('.view').forEach(function (v) { v.hidden = v.id !== 'view-' + view; });
    $('#filters').hidden = ['overview', 'manifesto', 'questions'].indexOf(view) < 0;
    updateExportLinks();
    ({ overview: renderOverview, manifesto: renderManifesto, knowledge: renderKnowledge, review: renderReview,
      questions: renderQuestions, documents: renderDocuments, prompt: renderPrompt, voice: renderVoiceLab })[view]();
  }
  function filterQuery() {
    var f = $('#filters'); var q = [];
    ['from', 'to', 'language', 'pillar', 'lga'].forEach(function (k) { var v = f[k].value; if (v) q.push(k + '=' + encodeURIComponent(v)); });
    return q.join('&');
  }
  function updateExportLinks() {
    var q = filterQuery();
    $('#exportCsv').href = API + '/export/questions.csv' + (q ? '?' + q : '');
    $('#exportReport').href = API + '/export/report.json' + (q ? '?' + q : '');
  }
  $('#filters').addEventListener('change', function () { updateExportLinks(); show(state.view); });
  $('#filters').addEventListener('submit', function (e) { e.preventDefault(); });

  /* ------------------------------------------------ overview ------------------------------------------------ */
  function stat(k, v, s) { return h('div', { class: 'stat' }, h('div', { class: 'k', text: k }), h('div', { class: 'v', text: v }), s ? h('div', { class: 's', text: s }) : null); }

  function renderOverview() {
    var root = $('#view-overview'); root.innerHTML = ''; root.appendChild(h('p', { class: 'muted', text: 'Loading…' }));
    var q = filterQuery();
    api('GET', '/analytics/summary' + (q ? '?' + q : '')).then(function (s) {
      root.innerHTML = '';
      var t = s.totals;
      root.appendChild(h('div', { class: 'stats' },
        stat('Conversations', num(t.conversations)),
        stat('Questions asked', num(t.questions)),
        stat('Avg response time', t.avgLatencyMs ? (Math.round(t.avgLatencyMs / 100) / 10) + ' s' : '–'),
        stat('Unanswered', num(t.unanswered), t.questions ? pct(t.unanswered / t.questions) + ' of questions' : ''),
        stat('Partly answered', num(t.partial)),
        stat('Model switches', num(t.switched), 'second opinion used'),
        stat('Outages', num(t.errors), 'all models failed')));
      root.appendChild(h('div', { class: 'grid' }, h('div', { id: 'trendSlot' })));
      renderTrend();
      var langLabel = function (x) { return LANG[x._id] || x._id; };
      root.appendChild(h('div', { class: 'grid cols-2', style: 'margin-top:14px' },
        hbarCard('Most discussed agenda pillars', s.pillars.map(function (p) { return { label: pillarName(p._id), value: p.count }; }), { col: 'Pillar', total: t.questions }),
        hbarCard('Topics asked about', s.topics.map(function (p) { return { label: topicName(p._id), value: p.count }; }), { col: 'Topic', total: t.questions }),
        hbarCard('Language selected', s.languages.map(function (x) { return { label: langLabel(x), value: x.count }; }), { col: 'Language' }),
        hbarCard('Language of the answer (≈ language spoken)', s.answerLangs.map(function (x) { return { label: langLabel(x), value: x.count }; }), { col: 'Language' }),
        hbarCard('Questions by LGA (voluntarily given)', s.lgas.map(function (x) { return { label: lgaName(x._id), value: x.count }; }), { col: 'LGA', empty: 'No user has chosen an LGA yet.' }),
        hbarCard('LGAs mentioned in questions', s.mentionedLgas.map(function (x) { return { label: lgaName(x._id), value: x.count }; }), { col: 'LGA' }),
        hbarCard('Answer status', s.statuses.map(function (x) { return { label: String(x._id || 'unknown').replace(/_/g, ' '), value: x.count }; }), { col: 'Status' })));
      root.appendChild(h('div', { class: 'grid cols-2', style: 'margin-top:14px' },
        h('div', { class: 'card' }, h('h2', { text: 'Most frequently asked questions' }), questionTable(s.topQuestions)),
        h('div', { class: 'card' }, h('h2', { text: 'AI model usage and performance' }), modelTable(s.models))));
    }).catch(fail);
  }
  function renderTrend() {
    var slot = $('#trendSlot'); if (!slot) return;
    var q = filterQuery();
    api('GET', '/analytics/trend?unit=' + state.trendUnit + (q ? '&' + q : '')).then(function (r) {
      var w = slot.clientWidth - 34;
      slot.innerHTML = ''; slot.appendChild(lineCard(r.points, state.trendUnit, w));
    }).catch(fail);
  }
  function questionTable(rows) {
    if (!rows.length) return h('p', { class: 'empty', text: 'No questions yet.' });
    return h('div', { class: 'scroll' }, h('table', { class: 'data' },
      h('thead', null, h('tr', null, h('th', { text: 'Question' }), h('th', { text: 'Pillars' }), h('th', { text: 'Times' }))),
      h('tbody', null, rows.map(function (r) { return h('tr', null, h('td', { text: r.question }), h('td', { text: (r.pillars || []).map(pillarName).join(', ') }), h('td', { class: 'num', text: num(r.count) })); }))));
  }
  function modelTable(rows) {
    if (!rows.length) return h('p', { class: 'empty', text: 'No model calls yet.' });
    return h('table', { class: 'data' },
      h('thead', null, h('tr', null, ['Provider', 'Model', 'Calls', 'OK', 'Failed', 'Quality retries', 'Avg time'].map(function (c) { return h('th', { text: c }); }))),
      h('tbody', null, rows.map(function (m) {
        return h('tr', null, h('td', { text: m.provider }), h('td', { text: m.model || '–' }), h('td', { class: 'num', text: num(m.attempts) }),
          h('td', { class: 'num', text: num(m.successes) }), h('td', { class: 'num', text: num(m.failures) }), h('td', { class: 'num', text: num(m.qualityRetries) }),
          h('td', { class: 'num', text: m.avgLatencyMs ? (Math.round(m.avgLatencyMs / 100) / 10) + ' s' : '–' }));
      })));
  }

  /* ------------------------------------------------ manifesto intelligence ------------------------------------------------ */
  function renderManifesto() {
    var root = $('#view-manifesto'); root.innerHTML = ''; root.appendChild(h('p', { class: 'muted', text: 'Loading…' }));
    var q = filterQuery();
    api('GET', '/analytics/manifesto' + (q ? '?' + q : '')).then(function (m) {
      root.innerHTML = '';
      root.appendChild(h('h1', { text: 'Manifesto Intelligence' }));
      root.appendChild(h('p', { class: 'muted', text: 'What people ask about each pillar of the agenda, where they needed more detail, and what the knowledge base could not answer. Based on ' + num(m.totalOnTopic) + ' on-topic questions. No personal data and no guesses about anyone’s political views.' }));
      root.appendChild(hbarCard('Public interest by pillar (share of on-topic questions)', m.pillars.map(function (p) {
        return { label: pillarName(p.pillar), value: p.count, extra: num(p.unanswered) + ' unanswered, ' + num(p.partial) + ' partial' };
      }), { col: 'Pillar', total: m.totalOnTopic }));
      var cards = h('div', { class: 'grid cols-2', style: 'margin-top:14px' });
      m.pillars.forEach(function (p) {
        cards.appendChild(h('div', { class: 'pillar-card' },
          h('h3', { text: pillarName(p.pillar) }),
          h('div', { class: 'meta', text: num(p.count) + ' questions · ' + pct(p.share) + ' of interest · ' + num(p.unanswered) + ' unanswered · ' + num(p.partial) + ' needed clarification · ' +
            Object.keys(p.languages).map(function (l) { return (LANG[l] || l) + ' ' + p.languages[l]; }).join(', ') }),
          h('div', { class: 'meta', style: 'margin-top:6px;font-weight:700', text: 'Common concerns (most asked):' }),
          h('ol', null, p.concerns.map(function (c) { return h('li', { text: c.question + ' (' + c.count + ')' }); }))));
      });
      root.appendChild(cards);
      root.appendChild(h('div', { class: 'grid cols-2', style: 'margin-top:14px' },
        h('div', { class: 'card' }, h('h2', { text: 'Frequently requested clarifications (partly answered)' }), questionTable(m.clarifications)),
        h('div', { class: 'card' }, h('h2', { text: 'Knowledge gaps (could not be answered)' }), questionTable(m.gaps))));
      root.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h2', { text: 'Questions the AI could not answer confidently (not yet reviewed)' }),
        m.lowConfidence.length ? h('div', { class: 'scroll' }, h('table', { class: 'data' },
          h('thead', null, h('tr', null, ['When', 'Question', 'Language', 'Status', 'Pillars'].map(function (c) { return h('th', { text: c }); }))),
          h('tbody', null, m.lowConfidence.map(function (r) {
            return h('tr', null, h('td', { text: dateStr(r.createdAt) }), h('td', { text: r.question }), h('td', { text: LANG[r.language] || r.language }), h('td', null, badge(r.answerStatus)), h('td', { text: (r.pillars || []).map(pillarName).join(', ') }));
          })))) : h('p', { class: 'empty', text: 'Nothing waiting.' })));
    }).catch(fail);
  }

  /* ------------------------------------------------ knowledge base ------------------------------------------------ */
  var kbFilters = { status: '', category: '', pillar: '', translation: '', q: '' };
  function renderKnowledge() {
    var root = $('#view-knowledge'); root.innerHTML = '';
    var sel = function (name, options) {
      return h('label', null, name.charAt(0).toUpperCase() + name.slice(1),
        h('select', { onchange: function (e) { kbFilters[name] = e.target.value; loadKb(); } },
          [h('option', { value: '', text: 'All' })].concat(options.map(function (o) { return h('option', { value: o[0], text: o[1], selected: kbFilters[name] === o[0] ? true : null }); }))));
    };
    root.appendChild(h('h1', { text: 'Knowledge base' }));
    root.appendChild(h('p', { class: 'muted', text: 'Only approved entries are used by the AI. New entries and edits wait for an approver. Unverified claims cannot be approved.' }));
    root.appendChild(h('div', { class: 'toolbar' },
      sel('status', [['approved', 'Approved'], ['pending_review', 'Pending review'], ['draft', 'Draft'], ['rejected', 'Rejected'], ['archived', 'Archived']]),
      sel('category', state.meta.categories.map(function (c) { return [c, c]; })),
      sel('pillar', Object.keys(state.meta.pillars).map(function (k) { return [k, state.meta.pillars[k].en]; })),
      sel('translation', [['draft', 'Hausa/Fulfulde draft'], ['missing', 'Hausa/Fulfulde missing']]),
      h('label', null, 'Search', h('input', { type: 'search', value: kbFilters.q, placeholder: 'id, title, text, keyword', oninput: debounce(function (e) { kbFilters.q = e.target.value; loadKb(); }, 300) })),
      h('span', { style: 'flex:1' }),
      h('a', { class: 'btn', href: API + '/export/knowledge.json', download: true, text: 'Export (JSON)' }),
      h('button', { class: 'btn primary', type: 'button', text: '+ New entry', onclick: function () { openEditor(null); } })));
    root.appendChild(h('div', { class: 'card', id: 'kbList' }, h('p', { class: 'muted', text: 'Loading…' })));
    loadKb();
  }
  function debounce(fn, ms) { var t; return function (e) { clearTimeout(t); t = setTimeout(function () { fn(e); }, ms); }; }
  function loadKb() {
    var q = Object.keys(kbFilters).filter(function (k) { return kbFilters[k]; }).map(function (k) { return k + '=' + encodeURIComponent(kbFilters[k]); }).join('&');
    api('GET', '/knowledge' + (q ? '?' + q : '')).then(function (r) {
      var box = $('#kbList'); box.innerHTML = '';
      box.appendChild(h('p', { class: 'muted', text: r.items.length + ' entries' }));
      box.appendChild(kbTable(r.items));
    }).catch(fail);
  }
  function kbTable(items) {
    return h('div', { class: 'scroll' }, h('table', { class: 'data' },
      h('thead', null, h('tr', null, ['Id', 'Topic', 'Category', 'Pillar', 'Status', 'Claim type', 'ha / ff', 'v', 'Updated'].map(function (c) { return h('th', { text: c }); }))),
      h('tbody', null, items.map(function (e) {
        return h('tr', { class: 'clickable', onclick: function () { openEditor(e.kbId); } },
          h('td', { text: e.kbId }), h('td', { text: (e.title && e.title.en) || '' }), h('td', { text: e.category }), h('td', { text: e.pillar ? pillarName(e.pillar) : '' }),
          h('td', null, badge(e.status), e.reviewState ? [' ', badge(e.reviewState === 'pending_review' ? 'pending_review' : e.reviewState), h('span', { class: 'muted', text: ' edit' })] : null),
          h('td', { text: (e.claimType || '').replace(/_/g, ' ') }),
          h('td', { text: ((e.translations || {}).ha || '–') + ' / ' + ((e.translations || {}).ff || '–') }),
          h('td', { class: 'num', text: e.version || 0 }), h('td', { text: dateStr(e.updatedAt) }));
      }))));
  }

  /* Editor dialog */
  var dlg = $('#editor');
  function field(label, input) { return h('label', null, label, input); }
  function langFields(prefix, value, opts) {
    value = value || {};
    return h('div', { class: 'row' }, ['en', 'ha', 'ff'].map(function (l) {
      var name = prefix + '_' + l;
      var input = opts.area ? h('textarea', { name: name, rows: opts.rows || 4 }) : h('input', { name: name });
      input.value = value[l] || '';
      return field(opts.label + ' (' + LANG[l] + (l === 'en' ? ', required' : '') + ')', input);
    }));
  }
  function selectEl(name, options, value, blank) {
    var s = h('select', { name: name }, (blank ? [h('option', { value: '', text: blank })] : []).concat(options.map(function (o) { return h('option', { value: o[0], text: o[1] }); })));
    s.value = value || '';
    return s;
  }
  function sourceRow(src) {
    src = src || {};
    var row = h('div', { class: 'src-row' },
      field('Title *', h('input', { name: 'src_title', value: src.title || '' })),
      field('URL', h('input', { name: 'src_url', type: 'url', value: src.url || '' })),
      field('Publisher', h('input', { name: 'src_publisher', value: src.publisher || '' })),
      field('Published', h('input', { name: 'src_publishedAt', placeholder: 'YYYY-MM-DD', value: src.publishedAt || '' })),
      field('Type', selectEl('src_type', [['official', 'official'], ['news', 'news'], ['press_release', 'press release'], ['opinion', 'opinion'], ['reference', 'reference'], ['document', 'document']], src.type || 'official')),
      h('button', { type: 'button', class: 'btn small danger', text: 'Remove', onclick: function () { row.remove(); } }));
    return row;
  }

  function openEditor(kbId, preset) {
    var load = kbId ? api('GET', '/knowledge/' + encodeURIComponent(kbId)) : Promise.resolve({ entry: null, history: [] });
    load.then(function (r) { buildEditor(r.entry, r.history, preset); dlg.showModal(); }).catch(fail);
  }

  function buildEditor(entry, history, preset) {
    var live = entry || {};
    var e = entry && entry.pending ? Object.assign({}, entry, entry.pending) : (entry || Object.assign({
      category: 'manifesto', claimType: 'stated_intention', verificationStatus: 'official_source', sources: [{ type: 'official' }],
      translations: { ha: 'missing', ff: 'missing' },
    }, preset || {}));
    var meta = state.meta;
    dlg.innerHTML = '';
    var form = h('form', { method: 'dialog' });
    form.appendChild(h('div', { class: 'chart-head' }, h('h2', { text: entry ? 'Entry: ' + entry.kbId : 'New knowledge entry' }),
      entry ? h('span', null, badge(entry.status), ' ', entry.reviewState ? badge(entry.reviewState) : null, ' v' + (entry.version || 0)) : null));
    if (entry && entry.pending) form.appendChild(h('div', { class: 'notice', text: 'This entry has an edit waiting for review. The AI still uses the live version until an approver approves the edit.' }));
    if (entry && entry.reviewNote) form.appendChild(h('div', { class: 'notice', text: 'Review note: ' + entry.reviewNote }));
    if (e.claimType === 'unverified') form.appendChild(h('div', { class: 'notice', text: 'UNVERIFIED claim. Check the source. Only change the claim type once the claim is confirmed; unverified entries cannot be approved.' }));

    form.appendChild(h('div', { class: 'row' },
      entry ? null : field('Id (optional)', h('input', { name: 'kbId', placeholder: 'auto from title' })),
      field('Category', selectEl('category', meta.categories.map(function (c) { return [c, c]; }), e.category)),
      field('Agenda pillar', selectEl('pillar', Object.keys(meta.pillars).map(function (k) { return [k, meta.pillars[k].en]; }), e.pillar, '— none —')),
      field('Claim type', selectEl('claimType', Object.keys(meta.claimTypes).map(function (k) { return [k, meta.claimTypes[k]]; }), e.claimType)),
      field('Verification', selectEl('verificationStatus', Object.keys(meta.verification).map(function (k) { return [k, meta.verification[k]]; }), e.verificationStatus)),
      field('Last verified', h('input', { name: 'lastVerified', placeholder: 'YYYY-MM-DD', value: e.lastVerified || '' }))));
    form.appendChild(langFields('title', e.title, { label: 'Topic / title' }));
    form.appendChild(langFields('question', e.question, { label: 'Question (FAQ only)' }));
    form.appendChild(langFields('content', e.content, { label: 'Information', area: true, rows: 6 }));
    form.appendChild(h('div', { class: 'row' },
      field('Hausa translation status', selectEl('tr_ha', [['missing', 'missing'], ['draft', 'draft'], ['reviewed', 'reviewed by native speaker']], (e.translations || {}).ha)),
      field('Fulfulde translation status', selectEl('tr_ff', [['missing', 'missing'], ['draft', 'draft'], ['reviewed', 'reviewed by native speaker']], (e.translations || {}).ff)),
      field('Keywords (comma separated, any language)', h('input', { name: 'keywords', value: (e.keywords || []).join(', ') }))));
    var topics = h('div', { class: 'checks' }, Object.keys(meta.topics).map(function (k) {
      return h('label', null, h('input', { type: 'checkbox', name: 'topic', value: k, checked: (e.topics || []).indexOf(k) >= 0 ? true : null }), meta.topics[k].en);
    }));
    var lgas = h('div', { class: 'checks' }, meta.lgas.map(function (l) {
      return h('label', null, h('input', { type: 'checkbox', name: 'lga', value: l.id, checked: (e.lgas || []).indexOf(l.id) >= 0 ? true : null }), l.name);
    }));
    form.appendChild(h('fieldset', null, h('legend', { text: 'Topics (for analytics)' }), topics));
    form.appendChild(h('fieldset', null, h('legend', { text: 'LGAs this entry is specifically about' }), lgas));
    var srcBox = h('fieldset', null, h('legend', { text: 'Sources (at least one)' }));
    (e.sources || []).forEach(function (s) { srcBox.appendChild(sourceRow(typeof s === 'string' ? { title: s } : s)); });
    srcBox.appendChild(h('div', null, h('button', { type: 'button', class: 'btn small', text: '+ Add source', onclick: function (ev) { ev.target.parentNode.before(sourceRow({ type: 'official' })); } })));
    form.appendChild(srcBox);
    form.appendChild(h('div', { class: 'row' },
      field('Editor note (shown to the AI, e.g. conflicts between sources)', h('textarea', { name: 'notes', rows: 2 }, e.notes || '')),
      h('label', { style: 'align-self:center' }, h('span', null, h('input', { type: 'checkbox', name: 'core', checked: e.core ? true : null }), ' Core fact (sent with every question)'))));

    if (entry && entry.pending) {
      form.appendChild(h('fieldset', null, h('legend', { text: 'Change waiting for review (English)' }),
        h('div', { class: 'diff' }, h('div', null, h('b', { text: 'Live: ' }), live.content.en), h('div', null, h('b', { text: 'Proposed: ' }), entry.pending.content.en))));
    }
    if (history && history.length) {
      form.appendChild(h('details', null, h('summary', { text: 'History (' + history.length + ')' }),
        h('table', { class: 'data' }, h('tbody', null, history.map(function (x) {
          return h('tr', null, h('td', { text: dateStr(x.at) }), h('td', { text: x.action + ' v' + x.version }), h('td', { text: x.by }), h('td', { text: x.note || '' }), h('td', { text: (x.snapshot.content && x.snapshot.content.en || '').slice(0, 160) }));
        })))));
    }

    var actions = h('div', { class: 'actions' });
    var btn = function (text, cls, fn) { actions.appendChild(h('button', { type: 'button', class: 'btn ' + (cls || ''), text: text, onclick: fn })); };
    var status = entry ? entry.status : 'new';
    if (status !== 'archived') {
      btn('Save draft', '', function () { save(form, entry, false); });
      btn('Save & submit for review', 'primary', function () { save(form, entry, true); });
    }
    if (entry && isApprover()) {
      var reviewable = status === 'pending_review' || status === 'draft' || (status === 'approved' && entry.pending);
      if (reviewable) {
        btn('Approve & publish', 'primary', function () { act(entry.kbId, 'approve', prompt('Approval note (optional, e.g. what you checked):') || ''); });
        btn('Reject', 'danger', function () { var n = prompt('Why is this rejected? (shown to the editor)'); if (n !== null) act(entry.kbId, 'reject', n); });
      }
      if (status === 'approved') btn('Archive (remove from AI)', 'danger', function () { var n = prompt('Reason for archiving:'); if (n !== null) act(entry.kbId, 'archive', n); });
      if (status === 'archived') btn('Restore for review', '', function () { act(entry.kbId, 'restore'); });
      if (['draft', 'rejected', 'archived'].indexOf(status) >= 0) btn('Delete permanently', 'danger', function () {
        if (confirm('Delete "' + entry.kbId + '" permanently? A copy is kept in the history.')) api('DELETE', '/knowledge/' + encodeURIComponent(entry.kbId)).then(function () { dlg.close(); toast('Deleted'); afterChange(); }).catch(fail);
      });
    }
    if (entry && entry.pending) btn('Discard pending edit', '', function () { act(entry.kbId, 'discard'); });
    btn('Close', '', function () { dlg.close(); });
    form.appendChild(h('p', { class: 'error', id: 'editorError', role: 'alert' }));
    form.appendChild(actions);
    dlg.appendChild(form);
  }

  function collect(form) {
    var g = function (n) { return form.elements[n] ? form.elements[n].value.trim() : ''; };
    var lang = function (p) { var o = {}; ['en', 'ha', 'ff'].forEach(function (l) { var v = g(p + '_' + l); if (v) o[l] = v; }); return Object.keys(o).length ? o : null; };
    var sources = $$('.src-row', form).map(function (r) {
      var v = function (n) { return $('[name=' + n + ']', r).value.trim(); };
      return { title: v('src_title'), url: v('src_url'), publisher: v('src_publisher'), publishedAt: v('src_publishedAt'), type: v('src_type') };
    }).filter(function (s) { return s.title || s.url; });
    var body = {
      category: g('category'), pillar: g('pillar') || null, claimType: g('claimType'), verificationStatus: g('verificationStatus'),
      title: lang('title'), question: lang('question'), content: lang('content'),
      translations: { ha: g('tr_ha'), ff: g('tr_ff') }, keywords: g('keywords'),
      topics: $$('input[name=topic]:checked', form).map(function (i) { return i.value; }),
      lgas: $$('input[name=lga]:checked', form).map(function (i) { return i.value; }),
      sources: sources, notes: g('notes'), core: form.elements.core.checked, lastVerified: g('lastVerified'),
    };
    if (form.elements.kbId && g('kbId')) body.kbId = g('kbId');
    return body;
  }
  function save(form, entry, submit) {
    var body = collect(form); body.submit = submit;
    var p = entry ? api('PUT', '/knowledge/' + encodeURIComponent(entry.kbId), body) : api('POST', '/knowledge', body);
    p.then(function (r) { toast(submit ? 'Saved and sent for review' : 'Draft saved'); buildEditor(r.entry, [], null); afterChange(); })
      .catch(function (err) { $('#editorError').textContent = err.message; });
  }
  function act(kbId, action, note) {
    api('POST', '/knowledge/' + encodeURIComponent(kbId) + '/' + action, { note: note || '' })
      .then(function (r) { toast('Done: ' + action); openEditorFromEntry(r.entry); afterChange(); })
      .catch(function (err) { var el = $('#editorError'); if (el) el.textContent = err.message; else fail(err); });
  }
  function openEditorFromEntry(entry) { api('GET', '/knowledge/' + encodeURIComponent(entry.kbId)).then(function (r) { buildEditor(r.entry, r.history); }).catch(fail); }
  function afterChange() { refreshReviewCount(); if (state.view === 'knowledge') loadKb(); if (state.view === 'review') renderReview(); }

  /* ------------------------------------------------ review queue ------------------------------------------------ */
  function refreshReviewCount() {
    api('GET', '/knowledge?review=1').then(function (r) { var b = $('#reviewCount'); b.textContent = r.items.length; b.hidden = !r.items.length; }).catch(function () {});
  }
  function renderReview() {
    var root = $('#view-review'); root.innerHTML = '';
    root.appendChild(h('h1', { text: 'Review queue' }));
    root.appendChild(h('p', { class: 'muted', text: isApprover() ? 'Check each entry against its source before approving. Approved entries are used by the AI immediately.' : 'Entries waiting for an approver. You can still edit them.' }));
    var box = h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Loading…' }));
    root.appendChild(box);
    api('GET', '/knowledge?review=1').then(function (r) {
      box.innerHTML = '';
      box.appendChild(r.items.length ? kbTable(r.items) : h('p', { class: 'empty', text: 'Nothing waiting for review.' }));
    }).catch(fail);
  }

  /* ------------------------------------------------ unanswered questions ------------------------------------------------ */
  function renderQuestions() {
    var root = $('#view-questions'); root.innerHTML = '';
    root.appendChild(h('h1', { text: 'Unanswered and unclear questions' }));
    root.appendChild(h('p', { class: 'muted', text: 'Questions the AI could not answer (or only partly) from the approved knowledge base. Add or update an entry, then mark the question resolved.' }));
    var showResolved = h('input', { type: 'checkbox', onchange: function () { load(); } });
    root.appendChild(h('div', { class: 'toolbar' }, h('label', { style: 'flex-direction:row;display:flex;gap:6px;align-items:center' }, showResolved, 'Show resolved too')));
    var box = h('div', { class: 'card' });
    root.appendChild(box);
    function load() {
      var q = filterQuery();
      api('GET', '/questions?status=unanswered,partial,unclear,error' + (showResolved.checked ? '' : '&resolved=false') + (q ? '&' + q : '')).then(function (r) {
        box.innerHTML = '';
        box.appendChild(h('p', { class: 'muted', text: r.count + ' questions' }));
        if (!r.items.length) { box.appendChild(h('p', { class: 'empty', text: 'Nothing here – well done.' })); return; }
        box.appendChild(h('div', { class: 'scroll' }, h('table', { class: 'data' },
          h('thead', null, h('tr', null, ['When', 'Question', 'Lang', 'Status', 'Pillars', 'LGA', ''].map(function (c) { return h('th', { text: c }); }))),
          h('tbody', null, r.items.map(function (x) {
            return h('tr', null, h('td', { text: dateStr(x.createdAt) }), h('td', { text: x.question }), h('td', { text: x.language }),
              h('td', null, badge(x.answerStatus), x.resolved ? [' ', badge('approved')] : null),
              h('td', { text: (x.pillars || []).map(pillarName).join(', ') }), h('td', { text: x.lga ? lgaName(x.lga) : (x.mentionedLga ? lgaName(x.mentionedLga) + ' (mentioned)' : '') }),
              h('td', null,
                h('button', { class: 'btn small', type: 'button', text: 'Create entry', onclick: function () {
                  openEditor(null, { title: { en: x.question }, question: { en: x.question }, category: 'faq', pillar: (x.pillars || [])[0] || null, content: { en: '' }, sources: [{ type: 'official' }] });
                } }), ' ',
                x.resolved ? null : h('button', { class: 'btn small', type: 'button', text: 'Mark resolved', onclick: function () {
                  var note = prompt('How was it resolved? (e.g. entry id added)') || '';
                  api('POST', '/questions/' + x._id + '/resolve', { note: note }).then(function () { toast('Resolved'); load(); }).catch(fail);
                } })));
          })))));
      }).catch(fail);
    }
    load();
  }

  /* ------------------------------------------------ documents ------------------------------------------------ */
  function renderDocuments() {
    var root = $('#view-documents'); root.innerHTML = '';
    root.appendChild(h('h1', { text: 'Upload a manifesto or source document' }));
    root.appendChild(h('p', { class: 'muted', text: 'Upload a text or Markdown file (or paste the text, e.g. copied from the manifesto PDF). It is split at headings into entries that wait for review – nothing is used by the AI until approved.' }));
    var meta = state.meta;
    var file = h('input', { type: 'file', accept: '.txt,.md,.markdown,text/plain,text/markdown' });
    var text = h('textarea', { rows: 12, placeholder: '# Pillar heading\nText…' });
    var fname = h('input', { placeholder: 'e.g. apm-manifesto-2027.md' });
    file.addEventListener('change', function () {
      var f = file.files[0]; if (!f) return;
      if (f.size > 1500000) { toast('File too large (max 1.5 MB of text).'); return; }
      fname.value = f.name;
      var rd = new FileReader(); rd.onload = function () { text.value = String(rd.result); }; rd.readAsText(f);
    });
    var sTitle = h('input'); var sUrl = h('input', { type: 'url' }); var sPub = h('input'); var sDate = h('input', { placeholder: 'YYYY-MM-DD' });
    var claim = selectEl('claimType', Object.keys(meta.claimTypes).map(function (k) { return [k, meta.claimTypes[k]]; }), 'stated_intention');
    var cat = selectEl('category', meta.categories.map(function (c) { return [c, c]; }), 'manifesto');
    var pil = selectEl('pillar', Object.keys(meta.pillars).map(function (k) { return [k, meta.pillars[k].en]; }), '', '— set per entry later —');
    var err = h('p', { class: 'error', role: 'alert' });
    root.appendChild(h('div', { class: 'card grid' },
      h('div', { class: 'row', style: 'display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))' },
        field('File', file), field('File name', fname), field('Source title *', sTitle), field('Source URL', sUrl), field('Publisher', sPub), field('Published (YYYY-MM-DD)', sDate),
        field('Claim type of its contents', claim), field('Category', cat), field('Pillar', pil)),
      h('div', { class: 'notice', text: 'Use "Official manifesto commitment" only for the ratified, published APM manifesto. Use "Publicly stated intention" for speeches, agenda pages and campaign statements.' }),
      field('Text', text), err,
      h('div', null, h('button', { class: 'btn primary', type: 'button', text: 'Import for review', onclick: function () {
        err.textContent = '';
        api('POST', '/documents', { filename: fname.value || 'document.txt', text: text.value,
          source: { title: sTitle.value, url: sUrl.value, publisher: sPub.value, publishedAt: sDate.value, type: 'document' },
          claimType: claim.value, category: cat.value, pillar: pil.value || null })
          .then(function (r) { toast(r.entries.length + ' entries created for review'); refreshReviewCount(); renderDocuments(); })
          .catch(function (e2) { err.textContent = e2.message; });
      } }))));
    var list = h('div', { class: 'card', style: 'margin-top:14px' }, h('h2', { text: 'Uploaded documents' }));
    root.appendChild(list);
    api('GET', '/documents').then(function (r) {
      if (!r.items.length) { list.appendChild(h('p', { class: 'empty', text: 'No documents uploaded yet.' })); return; }
      list.appendChild(h('table', { class: 'data' }, h('thead', null, h('tr', null, ['Uploaded', 'File', 'Source', 'Sections', 'By'].map(function (c) { return h('th', { text: c }); }))),
        h('tbody', null, r.items.map(function (d) {
          return h('tr', null, h('td', { text: dateStr(d.createdAt) }), h('td', { text: d.filename }), h('td', null, d.source.url ? h('a', { href: d.source.url, target: '_blank', rel: 'noopener noreferrer', text: d.source.title }) : d.source.title),
            h('td', { class: 'num', text: d.sections }), h('td', { text: d.uploadedBy }));
        }))));
    }).catch(fail);
  }

  /* ------------------------------------------------ system prompt ------------------------------------------------ */
  function renderPrompt() {
    var root = $('#view-prompt'); root.innerHTML = '';
    root.appendChild(h('h1', { text: 'System prompt' }));
    root.appendChild(h('p', { class: 'muted', text: 'The assistant’s personality and rules. Facts belong in the knowledge base, not here. Saving creates a new version; earlier versions are kept and can be re-activated.' }));
    api('GET', '/prompts').then(function (r) {
      var active = r.items.find(function (p) { return p.active; }) || r.items[0];
      var ta = h('textarea', { rows: 22, readonly: isApprover() ? null : true });
      ta.value = active ? active.text : '';
      root.appendChild(h('div', { class: 'card grid' },
        h('div', { class: 'muted', text: active ? 'Active: version ' + active.version + ' (' + dateStr(active.createdAt) + (active.createdBy ? ', ' + active.createdBy : '') + ')' : 'No prompt yet.' }),
        ta,
        isApprover() ? h('div', null, h('button', { class: 'btn primary', type: 'button', text: 'Save as new version and activate', onclick: function () {
          if (!confirm('Publish this prompt? The assistant uses it within seconds.')) return;
          api('POST', '/prompts', { text: ta.value }).then(function (x) { toast('Version ' + x.version + ' is active'); renderPrompt(); }).catch(fail);
        } })) : h('p', { class: 'muted', text: 'Only approvers can publish a new prompt.' })));
      root.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h2', { text: 'Versions' }),
        h('table', { class: 'data' }, h('tbody', null, r.items.map(function (p) {
          return h('tr', null, h('td', { text: 'v' + p.version }), h('td', { text: p.name }), h('td', { text: dateStr(p.createdAt) }), h('td', { text: p.createdBy || '' }),
            h('td', null, p.active ? badge('approved') : (p.archived ? badge('archived') : null)),
            h('td', null, !p.active && isApprover() && p.name === (active && active.name) ? h('button', { class: 'btn small', type: 'button', text: 'Activate', onclick: function () {
              api('POST', '/prompts/' + p.version + '/activate', {}).then(function () { toast('Activated v' + p.version); renderPrompt(); }).catch(fail);
            } }) : null));
        })))));
    }).catch(fail);
  }

  /* ------------------------------------------------ Voice lab ------------------------------------------------
   * Language testing: capability statuses per language, try every voice and recogniser, usage and estimated cost. */
  var SAMPLES = {
    en: 'Haske plans to support farmers in all 21 local government areas of Adamawa.',
    ha: 'Haske yana da shirin taimaka wa manoma a dukkan ƙananan hukumomi 21 na jihar Adamawa.',
    ff: 'Haske ina yiɗi wallude remooɓe e nder leyɗe 21 fof ɗe Adamawa.',
  };
  var LAB_LANG = { en: 'English (Nigeria)', ha: 'Hausa (Nigeria)', ff: 'Fulfulde (Nigeria)', auto: 'Automatic detection' };

  function adminFetch(url, opts) {
    opts = opts || {};
    opts.credentials = 'same-origin';
    opts.headers = Object.assign({ 'X-Admin-Request': '1' }, opts.headers || {});
    return fetch(API + url, opts);
  }
  function errorFrom(res) {
    return res.json().catch(function () { return {}; }).then(function (b) {
      var tried = (b.attempts || []).map(function (a) { return a.provider + (a.skipped ? ' (not available)' : a.ok === false ? ' (' + (a.error || 'failed') + ')' : ''); }).join(', ');
      throw new Error((b.error || ('HTTP ' + res.status)) + (tried ? ' – tried: ' + tried : ''));
    });
  }

  /** Small WAV recorder for the lab (same format as the app: 16 kHz mono). */
  function labRecorder(onDone) {
    var AC = window.AudioContext || window.webkitAudioContext;
    var r = { chunks: [], ctx: null, stream: null, proc: null };
    r.start = function () {
      r.ctx = new AC();
      return navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }).then(function (s) {
        r.stream = s;
        var src = r.ctx.createMediaStreamSource(s);
        r.proc = r.ctx.createScriptProcessor(4096, 1, 1);
        r.proc.onaudioprocess = function (e) { r.chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
        src.connect(r.proc); r.proc.connect(r.ctx.destination);
      });
    };
    r.stop = function () {
      var rate = r.ctx.sampleRate;
      try { r.proc.disconnect(); } catch (e) { /* ignore */ }
      r.stream.getTracks().forEach(function (tr) { tr.stop(); });
      r.ctx.close();
      var total = r.chunks.reduce(function (a, c) { return a + c.length; }, 0);
      var flat = new Float32Array(total); var o = 0;
      r.chunks.forEach(function (c) { flat.set(c, o); o += c.length; });
      var ratio = rate / 16000; var n = Math.floor(total / ratio);
      var buf = new ArrayBuffer(44 + n * 2); var v = new DataView(buf);
      var w = function (off, str) { for (var k = 0; k < str.length; k++) v.setUint8(off + k, str.charCodeAt(k)); };
      w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
      v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      w(36, 'data'); v.setUint32(40, n * 2, true);
      for (var i = 0; i < n; i++) { var x = Math.max(-1, Math.min(1, flat[Math.floor(i * ratio)])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
      onDone(new Blob([buf], { type: 'audio/wav' }));
    };
    return r;
  }

  function renderVoiceLab() {
    var root = $('#view-voice'); root.innerHTML = '';
    root.appendChild(h('h1', { text: 'Voice lab' }));
    root.appendChild(h('p', { class: 'muted', text: 'Check what works in each language, try every voice and recogniser, and follow usage. Every test is a real request and counts towards the free allowances.' }));
    var capsBox = h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Loading…' }));
    root.appendChild(capsBox);
    root.appendChild(pronunciationCard());
    root.appendChild(h('div', { class: 'lab-grid' }, ttsCard(), sttCard()));
    var usageBox = h('div', { class: 'card', style: 'margin-top:14px' }, h('p', { class: 'muted', text: 'Loading usage…' }));
    root.appendChild(usageBox);

    api('GET', '/speech/capabilities').then(function (c) {
      state.speechCaps = c;
      capsBox.innerHTML = '';
      capsBox.appendChild(h('h2', { text: 'Capabilities by language' }));
      var rows = ['en', 'ha', 'ff'].map(function (l) {
        var x = c.languages[l];
        var prov = function (list) { return list.map(function (p) { return p.name + (p.available ? '' : ' (off)'); }).join(' → ') || '–'; };
        return h('tr', null,
          h('td', null, h('strong', { text: x.label }), h('div', null, badge(x.overall))),
          h('td', null, badge(x.speechRecognition.status), h('div', { class: 'muted small', text: prov(x.speechRecognition.providers) }), h('div', { class: 'small', text: x.speechRecognition.note })),
          h('td', null, badge(x.aiResponse.status), h('div', { class: 'small', text: x.aiResponse.note })),
          h('td', null, badge(x.textToSpeech.status), h('div', { class: 'muted small', text: prov(x.textToSpeech.providers.filter(function (p) { return p.id !== 'recordings' || p.available; })) }),
            x.textToSpeech.voices.length ? h('div', { class: 'small', text: 'Voices: ' + x.textToSpeech.voices.map(function (v) { return v.id + ' (' + (v.gender || '?') + (v.verified ? ', verified' : '') + ')'; }).join(', ') }) : null,
            h('div', { class: 'small', text: x.textToSpeech.note })),
          h('td', null, badge(x.regionalAccuracy.status), h('div', { class: 'small', text: x.regionalAccuracy.note })));
      });
      capsBox.appendChild(h('div', { class: 'table-wrap' }, h('table', { class: 'data lab-caps' },
        h('thead', null, h('tr', null, ['Language', 'Speech recognition', 'AI answer', 'Voice (text to speech)', 'Regional accuracy'].map(function (x) { return h('th', { text: x }); }))),
        h('tbody', null, rows))));
      capsBox.appendChild(h('p', { class: 'muted small', text: 'Automatic language detection: ' + c.autoDetect.status + ' – ' + c.autoDetect.note }));
      capsBox.appendChild(h('p', { class: 'muted small', text: Object.keys(c.statuses).map(function (k) { return k + ' = ' + c.statuses[k]; }).join(' · ') }));
      var az = c.providers && c.providers.azure;
      if (az) capsBox.appendChild(h('p', { class: 'muted small', text: 'Azure: region ' + az.region + ', recognition locale ' + az.sttLocale + ', voices checked ' + (az.voicesVerifiedAt ? dateStr(az.voicesVerifiedAt) : 'not yet') }));
      var voiceSel = $('#labVoice');
      if (voiceSel) {
        voiceSel.innerHTML = '';
        c.languages.en.textToSpeech.voices.forEach(function (v) { voiceSel.appendChild(h('option', { value: v.id, text: v.label + ' (' + (v.gender || '') + ')' })); });
      }
    }).catch(function (e) { capsBox.innerHTML = ''; capsBox.appendChild(h('p', { class: 'error', text: e.message })); });

    renderUsage(usageBox);
  }


  /** Compare IPA spellings of "Haské" on Ezinne and Abeo, then choose the one every English answer uses. */
  function pronunciationCard() {
    var card = h('div', { class: 'card', id: 'pronCard', style: 'margin-top:14px' }, h('p', { class: 'muted', text: 'Loading pronunciation…' }));
    var player = new Audio();
    api('GET', '/speech/pronunciation').then(function (p) {
      card.innerHTML = '';
      card.appendChild(h('h2', { text: 'Pronunciation of “' + p.word + '” (Nigerian English voices)' }));
      card.appendChild(h('p', { class: 'muted small', text: 'The written name never changes. For the English voices only, “' + p.word + '” is sent to Azure with an IPA spelling (SSML phoneme), aiming at two clear syllables: HAS + KE. Listen to each option with both voices, then choose one.' }));
      var currentEl = h('p', { class: 'small' });
      function showCurrent(c) {
        currentEl.innerHTML = '';
        currentEl.appendChild(document.createTextNode('In use now: '));
        currentEl.appendChild(h('strong', { class: 'ipa', text: '/' + c.ph + '/' }));
        currentEl.appendChild(document.createTextNode(c.updatedBy ? ' – chosen by ' + c.updatedBy + ', ' + dateStr(c.updatedAt) : ' – default (not chosen yet)'));
        $$('#pronCard tr[data-ph]').forEach(function (tr) { tr.classList.toggle('chosen', tr.dataset.ph === c.ph); });
      }
      var text = h('input', { type: 'text', maxlength: 200, style: 'width:100%' });
      text.value = p.sample;
      var result = h('p', { class: 'small', 'aria-live': 'polite' });
      function play(ph, voice, btn) {
        btn.disabled = true; result.textContent = 'Generating ' + voice.label + ' /' + ph + '/…';
        adminFetch('/speech/pronunciation/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ph: ph, voice: voice.id, text: text.value }) })
          .then(function (res) {
            if (!res.ok) return errorFrom(res);
            return res.blob().then(function (b) { player.src = URL.createObjectURL(b); player.play().catch(function () {}); result.textContent = voice.label + ' /' + ph + '/ – ' + res.headers.get('X-Voice-Latency') + ' ms'; });
          })
          .catch(function (e) { result.textContent = 'Failed: ' + e.message; })
          .finally(function () { btn.disabled = false; });
      }
      function choose(ph) {
        if (!confirm('Use /' + ph + '/ for “' + p.word + '” in every English answer?')) return;
        api('POST', '/speech/pronunciation', { ph: ph }).then(function (r) { showCurrent(r.current); toast('Pronunciation saved'); }).catch(fail);
      }
      function row(c, custom) {
        var phCell = custom || h('span', { class: 'ipa', text: '/' + c.ph + '/' });
        var getPh = function () { return custom ? custom.value.trim() : c.ph; };
        return h('tr', { 'data-ph': custom ? null : c.ph },
          h('td', null, phCell), h('td', { class: 'small', text: c.label }),
          h('td', null, p.voices.map(function (v) {
            var b = h('button', { class: 'btn small', type: 'button', text: '▶ ' + v.label, onclick: function () { if (getPh()) play(getPh(), v, b); } });
            return b;
          })),
          h('td', null, isApprover() ? h('button', { class: 'btn small', type: 'button', text: 'Use this', onclick: function () { if (getPh()) choose(getPh()); } }) : null));
      }
      var customInput = h('input', { type: 'text', placeholder: 'e.g. ˈhɑs.kɛ', maxlength: 40, style: 'width:9em' });
      card.appendChild(currentEl);
      card.appendChild(h('label', { class: 'small' }, 'Sentence to test ', text));
      card.appendChild(h('div', { class: 'table-wrap' }, h('table', { class: 'data pron' },
        h('thead', null, h('tr', null, ['IPA', 'Sounds like', 'Listen', ''].map(function (x) { return h('th', { text: x }); }))),
        h('tbody', null, p.candidates.map(function (c) { return row(c); }).concat([row({ label: 'Your own IPA spelling (English IPA phones, ˈ stress, . between syllables)' }, customInput)])))));
      card.appendChild(result);
      card.appendChild(h('p', { class: 'muted small', text: 'Ask Hausa speakers from Adamawa which option sounds right. Only approvers can choose. The choice applies at once; audio made earlier with another spelling is not reused.' }));
      showCurrent(p.current);
    }).catch(function (e) { card.innerHTML = ''; card.appendChild(h('p', { class: 'error', text: e.message })); });
    return card;
  }

  function ttsCard() {
    var lang = h('select', { id: 'labTtsLang' }, ['en', 'ha', 'ff'].map(function (l) { return h('option', { value: l, text: LAB_LANG[l] }); }));
    var provider = h('select', null, [['', 'Automatic (app order)'], ['azure', 'Azure AI Speech'], ['gemini', 'Google Gemini TTS'], ['custom', 'Dedicated voice service'], ['recordings', 'Recorded voice']].map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
    var voice = h('select', { id: 'labVoice' });
    var text = h('textarea', { rows: 3, maxlength: 400 });
    text.value = SAMPLES.en;
    lang.addEventListener('change', function () { text.value = SAMPLES[lang.value]; voice.disabled = lang.value !== 'en'; });
    var player = h('audio', { controls: true, style: 'width:100%;margin-top:8px' });
    var result = h('p', { class: 'small', 'aria-live': 'polite' });
    var go = h('button', { class: 'btn primary', type: 'button', text: '▶ Speak', onclick: function () {
      go.disabled = true; result.textContent = 'Generating…';
      adminFetch('/speech/test/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: lang.value, text: text.value, provider: provider.value || undefined, voice: lang.value === 'en' ? voice.value : undefined }) })
        .then(function (res) {
          if (!res.ok) return errorFrom(res);
          var info = 'Provider: ' + res.headers.get('X-Voice-Provider') + ' · voice: ' + (res.headers.get('X-Voice-Name') || '–') + ' · ' +
            res.headers.get('X-Voice-Latency') + ' ms' + (res.headers.get('X-Voice-Cached') === '1' ? ' (from cache)' : '');
          return res.blob().then(function (b) { player.src = URL.createObjectURL(b); player.play().catch(function () {}); result.textContent = info; });
        })
        .catch(function (e) { result.textContent = 'Failed: ' + e.message; })
        .finally(function () { go.disabled = false; renderUsage(); });
    } });
    return h('div', { class: 'card grid' }, h('h2', { text: 'Text to speech' }),
      h('label', null, 'Language ', lang), h('label', null, 'Provider ', provider), h('label', null, 'English voice ', voice),
      h('label', null, 'Text (max 400 characters)', text), h('div', null, go), result, player,
      h('p', { class: 'muted small', text: 'Ask a native speaker to listen: is it the right language, are the words right, does it sound natural for Adamawa?' }));
  }

  function sttCard() {
    var lang = h('select', null, ['en', 'ha', 'ff', 'auto'].map(function (l) { return h('option', { value: l, text: LAB_LANG[l] }); }));
    var provider = h('select', null, [['', 'Automatic (app order)'], ['azure', 'Azure fast transcription (en-NG)'], ['gemini', 'Google Gemini transcription'], ['whisper', 'Groq Whisper (en, ha)']].map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
    var result = h('div', { class: 'small', 'aria-live': 'polite' });
    var file = h('input', { type: 'file', accept: 'audio/*' });
    var rec = null;
    function send(blob) {
      result.textContent = 'Recognising…';
      adminFetch('/speech/test/stt?lang=' + lang.value + (provider.value ? '&provider=' + provider.value : ''), { method: 'POST', headers: { 'Content-Type': blob.type || 'audio/wav' }, body: blob })
        .then(function (res) { return res.ok ? res.json() : errorFrom(res); })
        .then(function (r) {
          result.innerHTML = '';
          result.appendChild(h('p', null, h('strong', { text: '“' + r.text + '”' })));
          result.appendChild(h('p', { class: 'muted', text: 'Provider: ' + r.provider + ' (' + r.model + ') · language: ' + r.lang + ' · ' + r.latencyMs + ' ms · audio ' + r.audioSec + ' s' }));
          if (r.detection) result.appendChild(h('p', { class: 'muted', text: 'Detection: ' + r.detection.method + ', confidence ' + r.detection.confidence + (r.detection.reliable ? '' : ' (unsure – the selected language would be kept)') }));
        })
        .catch(function (e) { result.textContent = 'Failed: ' + e.message; })
        .finally(function () { renderUsage(); });
    }
    var recBtn = h('button', { class: 'btn primary', type: 'button', text: '● Record', onclick: function () {
      if (rec) { recBtn.textContent = '● Record'; var r = rec; rec = null; r.stop(); return; }
      rec = labRecorder(send);
      rec.start().then(function () { recBtn.textContent = '■ Stop and recognise'; result.textContent = 'Recording… speak now.'; })
        .catch(function (e) { rec = null; result.textContent = 'Microphone: ' + e.message; });
    } });
    file.addEventListener('change', function () { if (file.files[0]) send(file.files[0]); file.value = ''; });
    return h('div', { class: 'card grid' }, h('h2', { text: 'Speech recognition' }),
      h('label', null, 'Language ', lang), h('label', null, 'Provider ', provider),
      h('div', null, recBtn, ' ', h('label', { class: 'btn' }, 'Upload audio… ', file)), result,
      h('p', { class: 'muted small', text: 'Test with real speakers from Adamawa (not synthetic voices) before trusting the Hausa and Fulfulde results.' }));
  }

  function renderUsage(box) {
    box = box || $('#labUsage');
    if (!box) return;
    box.id = 'labUsage';
    api('GET', '/speech/usage').then(function (u) {
      box.innerHTML = '';
      box.appendChild(h('h2', { text: 'Usage this month (' + u.month + ')' }));
      var f = u.azureFreeTier;
      box.appendChild(h('div', { class: 'stats' },
        stat('Requests', num(u.totals.requests)),
        stat('Recognition', (u.totals.sttMinutes || 0) + ' min'),
        stat('Voice', num(u.totals.ttsChars) + ' chars'),
        stat('Azure voice (F0)', f.ttsUsedPct + '%', num(f.ttsChars) + ' of ' + num(f.ttsCharsLimit) + ' chars'),
        stat('Azure recognition (F0)', f.sttUsedPct + '%', f.sttMinutes + ' of ' + f.sttMinutesLimit + ' min'),
        stat('Est. cost if paid', '$' + u.totals.estCostUsd.toFixed(4), 'free tiers: $0')));
      box.appendChild(h('table', { class: 'data' },
        h('thead', null, h('tr', null, ['Provider', 'Kind', 'Requests', 'Failed', 'Characters', 'Audio (min)', 'Avg latency', 'Est. cost'].map(function (x) { return h('th', { text: x }); }))),
        h('tbody', null, u.byProvider.map(function (r) {
          return h('tr', null, h('td', { text: r.provider }), h('td', { text: r.kind === 'stt' ? 'recognition' : 'voice' }), h('td', { class: 'num', text: num(r.requests) }),
            h('td', { class: 'num', text: num(r.failed) }), h('td', { class: 'num', text: num(r.chars) }), h('td', { class: 'num', text: r.audioMinutes }),
            h('td', { class: 'num', text: r.avgLatencyMs + ' ms' }), h('td', { class: 'num', text: '$' + r.estCostUsd.toFixed(4) }));
        }))));
      box.appendChild(h('p', { class: 'muted small', text: u.note + ' Azure is skipped automatically at ' + f.guardPct + '% of a free allowance.' }));
    }).catch(function (e) { box.innerHTML = ''; box.appendChild(h('p', { class: 'error', text: e.message })); });
  }

  /* ------------------------------------------------ boot ------------------------------------------------ */
  api('GET', '/status').then(function (s) {
    if (!s.configured) { showLogin(); $('#loginError').textContent = 'Admin sign-in is not configured on the server (ADMIN_SESSION_SECRET).'; return; }
    return api('GET', '/me').then(function (b) { start(b.admin); }).catch(function () { showLogin(); });
  }).catch(function () { showLogin(); });
})();
