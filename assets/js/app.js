/* ============================================================================
   FPA AI — FP&A Planning Studio · application shell
   Sidebar / topbar / context bar rendering, persisted state, drawers, toasts,
   CSV + print export and the deterministic FP&A copilot. No network calls.
   ========================================================================== */
window.FPApp = (function () {
  'use strict';
  var D = window.FPD, C = window.FPC;
  var App = {};
  var STORE = 'fpa.planning.state.v1';

  /* ------------------------------------------------------------- helpers -- */
  App.byId = function (id) { return document.getElementById(id); };
  App.q = function (sel, root) { return (root || document).querySelector(sel); };
  App.qa = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  App.html = function (id, str) { var el = typeof id === 'string' ? App.byId(id) : id; if (el) el.innerHTML = str; return el; };
  App.on = function (el, ev, fn) { if (el) el.addEventListener(ev, fn); };
  App.safe = function (s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  App.icon = function (name, cls) { return '<i data-lucide="' + name + '"' + (cls ? ' class="' + cls + '"' : '') + '></i>'; };
  App.refreshIcons = function () { if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); };
  App.money = C.money; App.pct = C.pct; App.num = C.num;
  App.delta = function (v, fmt, invertGood) {
    var cls = C.deltaClass(v, invertGood);
    var arrow = cls === 'up' ? 'trending-up' : (cls === 'down' ? 'trending-down' : 'minus');
    return '<span class="delta ' + cls + '">' + App.icon(arrow) + (fmt || C.signedPct(v)) + '</span>';
  };

  /* --------------------------------------------------------------- state -- */
  var DEFAULTS = {
    entityId: 'all', scenarioId: 'base', theme: 'dark', collapsed: false,
    scope: 'ytd', chat: [], readAlerts: [], driverOverrides: {}, lastRefresh: 'Updated just now'
  };
  App.state = Object.assign({}, DEFAULTS);

  App.load = function () {
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) App.state = Object.assign({}, DEFAULTS, JSON.parse(raw));
    } catch (e) { /* private mode — defaults are fine */ }
    if (!D.scenarioPresets[App.state.scenarioId]) App.state.scenarioId = 'base';
    document.documentElement.setAttribute('data-theme', App.state.theme);
    document.body.classList.toggle('collapsed', !!App.state.collapsed);
  };
  App.save = function () {
    try { localStorage.setItem(STORE, JSON.stringify(App.state)); } catch (e) { /* ignore */ }
  };
  App.reset = function () {
    try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ }
    App.state = Object.assign({}, DEFAULTS);
    App.save(); location.reload();
  };
  App.scenario = function () { return D.scenarioPresets[App.state.scenarioId] || D.scenarioPresets.base; };
  App.scope = function () { return App.state.scope || 'ytd'; };
  /* Re-render hook that each page registers */
  App.renderers = [];
  App.register = function (fn) { App.renderers.push(fn); };
  App.renderAll = function () { App.renderers.forEach(function (fn) { try { fn(); } catch (e) { console.warn(e); } }); };

  /* ------------------------------------------------------------ navigation -- */
  var NAV = [
    {
      label: 'Plan', items: [
        { id: 'overview', label: 'Planning Overview', icon: 'layout-dashboard', href: 'index.html' },
        { id: 'budget', label: 'Budget Builder', icon: 'table-2', href: 'budget.html' },
        { id: 'forecast', label: 'Rolling Forecast', icon: 'trending-up', href: 'forecast.html' }
      ]
    },
    {
      label: 'Analyse', items: [
        { id: 'variance', label: 'Variance Analysis', icon: 'git-compare-arrows', href: 'variance.html', badge: 'alert' },
        { id: 'pnl', label: 'P&L Explorer', icon: 'sheet', href: 'pnl.html' },
        { id: 'workforce', label: 'Workforce Planning', icon: 'users', href: 'workforce.html' }
      ]
    },
    {
      label: 'Decide', items: [
        { id: 'scenarios', label: 'Scenario Lab', icon: 'flask-conical', href: 'scenarios.html' }
      ]
    }
  ];
  App.NAV = NAV;
  App.pageTitle = function (id) {
    var out = '';
    NAV.forEach(function (g) { g.items.forEach(function (i) { if (i.id === id) out = i.label; }); });
    return out;
  };
  App.pageHref = function (id) {
    var out = 'index.html';
    NAV.forEach(function (g) { g.items.forEach(function (i) { if (i.id === id) out = i.href; }); });
    return out;
  };

  /* -------------------------------------------------------------- sidebar -- */
  App.renderSidebar = function (activeId) {
    var alertCount = 0;
    try {
      alertCount = C.alerts(App.state.entityId, App.scenario())
        .filter(function (a) { return App.state.readAlerts.indexOf(a.id) < 0; }).length;
    } catch (e) { alertCount = 0; }
    var k = null;
    try { k = C.kpis(App.state.entityId, App.scenario()); } catch (e) { k = null; }
    var attain = k ? k.attainment : 1;

    var h = '' +
      '<a class="brand" href="../index.html" aria-label="FPA AI — all financial tools" title="FPA AI — all financial tools">' +
        '<span class="brand-logo"><img src="assets/images/fpa-logo-transparent.png" alt="FPA AI"></span>' +
        '<span class="brand-text"><span class="brand-name">FP&amp;A Planning</span>' +
          '<span class="brand-tag">Planning studio</span></span>' +
      '</a>' +
      '<div class="sidebar-scroll">';
    NAV.forEach(function (g) {
      h += '<div class="nav-group"><div class="nav-group-label">' + g.label + '</div>';
      g.items.forEach(function (i) {
        var badge = (i.badge === 'alert' && alertCount > 0) ? '<span class="nav-badge">' + alertCount + '</span>' : '';
        h += '<a class="nav-item' + (i.id === activeId ? ' active' : '') + '" href="' + i.href + '"' +
          (i.id === activeId ? ' aria-current="page"' : '') + ' title="' + i.label + '">' +
          App.icon(i.icon) + '<span class="nav-label">' + i.label + '</span>' + badge + '</a>';
      });
      h += '</div>';
    });
    h += '</div>';
    h += '<div class="side-card">' +
      '<div class="sc-top"><span class="dot"></span> Plan attainment</div>' +
      '<div class="sc-main">' + C.pct(attain) + '</div>' +
      '<div class="sc-sub">FY26 revenue ' + (k ? C.money(k.fyRevenue) : '—') + ' vs plan</div>' +
      '<div class="sc-bar"><span style="width:' + Math.min(100, attain * 100).toFixed(1) + '%"></span></div>' +
    '</div>';
    h += '<div class="sidebar-foot">' +
      '<a class="nav-item" href="../index.html" title="All finance tools">' + App.icon('layout-grid') +
        '<span class="nav-label">All finance tools</span></a>' +
      '<button class="nav-item" id="collapseBtn" title="Collapse sidebar">' + App.icon('panel-left-close') +
        '<span class="nav-label">Collapse sidebar</span></button>' +
    '</div>';

    App.html('sidebar', h);
    App.on(App.byId('collapseBtn'), 'click', function () {
      App.state.collapsed = !App.state.collapsed;
      document.body.classList.toggle('collapsed', App.state.collapsed);
      App.save();
      setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 240);
    });
    App.refreshIcons();
    return alertCount;
  };

  /* --------------------------------------------------------------- topbar -- */
  App.renderTopbar = function () {
    var entOpts = D.entities.map(function (e) {
      return '<option value="' + e.id + '"' + (e.id === App.state.entityId ? ' selected' : '') + '>' + App.safe(e.short) + '</option>';
    }).join('');
    var scenOpts = Object.keys(D.scenarioPresets).map(function (k) {
      var p = D.scenarioPresets[k];
      return '<option value="' + k + '"' + (k === App.state.scenarioId ? ' selected' : '') + '>' + App.safe(p.name) + '</option>';
    }).join('');

    var h = '' +
      '<button class="icon-btn mobile-menu-btn" id="mobileMenu" aria-label="Open navigation">' + App.icon('menu') + '</button>' +
      '<div class="ctx-bar">' +
        '<select class="ctx-select" id="ctxEntity" aria-label="Legal entity">' + entOpts + '</select>' +
        '<select class="ctx-select hide-md" id="ctxScenario" aria-label="Scenario">' + scenOpts + '</select>' +
        '<span class="ctx-date hide-lg">' + App.icon('calendar-days') + ' ' + D.todayLong + '</span>' +
      '</div>' +
      '<div class="topbar-right">' +
        '<span class="demo-chip hide-sm">' + App.icon('shield-check') + ' Sample data</span>' +
        '<button class="icon-btn" id="aiBtn" aria-label="Open FP&A copilot" title="FP&A copilot">' + App.icon('sparkles') + '</button>' +
        '<button class="icon-btn" id="notifBtn" aria-label="Alerts" title="Planning alerts">' + App.icon('bell') +
          '<span class="dot-badge" id="notifCount">0</span></button>' +
        '<button class="icon-btn" id="themeBtn" aria-label="Toggle theme" title="Light / dark">' +
          App.icon(App.state.theme === 'dark' ? 'sun' : 'moon') + '</button>' +
        '<button class="user-chip" id="userChip" aria-label="User menu">' +
          '<span class="avatar">MC</span>' +
          '<span><span class="uc-name">Megan Caldwell</span><span class="uc-role">Chief Financial Officer</span></span>' +
          App.icon('chevron-down') +
        '</button>' +
      '</div>';

    App.html('topbar', h);
    App.on(App.byId('ctxEntity'), 'change', function () { App.state.entityId = this.value; App.save(); App.renderAll(); });
    App.on(App.byId('ctxScenario'), 'change', function () { App.state.scenarioId = this.value; App.save(); App.renderAll(); });
    App.on(App.byId('themeBtn'), 'click', App.toggleTheme);
    App.on(App.byId('aiBtn'), 'click', function () { App.copilot.toggle(); });
    App.on(App.byId('notifBtn'), 'click', App.openAlerts);
    App.on(App.byId('userChip'), 'click', App.openUserMenu);
    App.on(App.byId('mobileMenu'), 'click', function () { document.body.classList.toggle('nav-open'); });
    App.refreshIcons();
    App.updateNotifCount();
  };

  App.updateNotifCount = function () {
    var el = App.byId('notifCount');
    if (!el) return;
    var n = 0;
    try {
      n = C.alerts(App.state.entityId, App.scenario())
        .filter(function (a) { return App.state.readAlerts.indexOf(a.id) < 0; }).length;
    } catch (e) { n = 0; }
    el.textContent = n;
    el.style.display = n ? 'grid' : 'none';
  };

  App.toggleTheme = function () {
    App.state.theme = App.state.theme === 'dark' ? 'light' : 'dark';
    App.save();
    document.documentElement.setAttribute('data-theme', App.state.theme);
    App.renderAll();
  };

  /* ----------------------------------------------------------- contextbar -- */
  App.renderContext = function (crumb) {
    var ent = C.entity(App.state.entityId);
    var scen = App.scenario();
    var h = '<div>' +
      '<span class="context-org">' + App.safe(D.org.name.toUpperCase()) + '</span>' +
      '<span class="context-sep"> / </span><span>' + App.safe(ent.name) + '</span>' +
      '<span class="context-sep"> / </span><span>' + App.safe(crumb || 'Planning studio') + '</span>' +
      '<span class="context-sep"> / </span><span class="num">' + App.safe(C.scopeLabel(App.scope())) + '</span>' +
    '</div>' +
    '<div class="context-right">' +
      '<span><span class="live-dot"></span> ' + App.safe(App.state.lastRefresh) + '</span>' +
      '<span class="hide-sm">' + App.icon('flask-conical') + ' Scenario: ' + App.safe(scen.name) + '</span>' +
      '<span class="hide-md">' + App.safe(D.org.entityType) + '</span>' +
    '</div>';
    App.html('contextbar', h);
    App.refreshIcons();
  };

  /* --------------------------------------------------------------- toasts -- */
  App.toast = function (title, text, kind) {
    var stack = App.byId('toastStack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'toastStack'; stack.className = 'toast-stack';
      document.body.appendChild(stack);
    }
    var icons = { success: 'check-circle-2', error: 'x-circle', info: 'info', warn: 'alert-triangle' };
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || 'info');
    el.innerHTML = App.icon(icons[kind] || 'info') +
      '<div><div class="toast-title">' + App.safe(title) + '</div>' +
      (text ? '<div class="toast-text">' + App.safe(text) + '</div>' : '') + '</div>';
    stack.appendChild(el);
    App.refreshIcons();
    setTimeout(function () {
      el.style.transition = 'opacity .25s ease, transform .25s ease';
      el.style.opacity = '0'; el.style.transform = 'translateY(8px)';
      setTimeout(function () { el.remove(); }, 260);
    }, 4200);
  };

  /* ----------------------------------------------------- overlays/drawers -- */
  App.closeOverlay = function () { var root = App.byId('overlayRoot'); if (root) root.innerHTML = ''; };
  function ensureOverlay() {
    var root = App.byId('overlayRoot');
    if (!root) { root = document.createElement('div'); root.id = 'overlayRoot'; document.body.appendChild(root); }
    return root;
  }
  App.drawer = function (opts) {
    var root = ensureOverlay();
    root.innerHTML = '<div class="overlay" id="overlayBg"><aside class="drawer" role="dialog" aria-modal="true" aria-label="' +
      App.safe(opts.title || 'Details') + '">' +
      '<div class="drawer-head"><div style="flex:1"><div class="drawer-title">' + App.safe(opts.title || '') + '</div>' +
      (opts.sub ? '<div class="drawer-sub">' + App.safe(opts.sub) + '</div>' : '') + '</div>' +
      '<button class="icon-btn" id="drawerClose" aria-label="Close">' + App.icon('x') + '</button></div>' +
      '<div class="drawer-body">' + (opts.body || '') + '</div>' +
      (opts.footer ? '<div class="drawer-foot">' + opts.footer + '</div>' : '') +
      '</aside></div>';
    App.refreshIcons();
    App.on(App.byId('overlayBg'), 'click', function (e) { if (e.target === this) App.closeOverlay(); });
    App.on(App.byId('drawerClose'), 'click', App.closeOverlay);
    return root;
  };
  App.modal = function (opts) {
    var root = ensureOverlay();
    root.innerHTML = '<div class="modal-wrap" id="overlayBg"><div class="modal" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><div style="flex:1"><div class="drawer-title">' + App.safe(opts.title || '') + '</div>' +
      (opts.sub ? '<div class="drawer-sub">' + App.safe(opts.sub) + '</div>' : '') + '</div>' +
      '<button class="icon-btn" id="drawerClose" aria-label="Close">' + App.icon('x') + '</button></div>' +
      '<div class="modal-body">' + (opts.body || '') + '</div>' +
      (opts.footer ? '<div class="modal-foot">' + opts.footer + '</div>' : '') +
      '</div></div>';
    App.refreshIcons();
    App.on(App.byId('overlayBg'), 'click', function (e) { if (e.target === this) App.closeOverlay(); });
    App.on(App.byId('drawerClose'), 'click', App.closeOverlay);
    return root;
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') App.closeOverlay();
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); App.copilot.toggle(); }
  });

  /* --------------------------------------------------------------- alerts -- */
  App.openAlerts = function () {
    var list = C.alerts(App.state.entityId, App.scenario());
    var tone = { high: 'red', medium: 'amber', low: 'cyan' };
    var body = list.length ? list.map(function (a) {
      return '<div class="insight ' + (tone[a.severity] || 'cyan') + '">' +
        '<div class="insight-ico">' + App.icon(a.icon || 'alert-triangle') + '</div>' +
        '<div style="flex:1"><div class="insight-title">' + App.safe(a.title) + '</div>' +
        '<div class="insight-text">' + App.safe(a.text) + '</div>' +
        '<div class="insight-meta"><span class="badge ' + (tone[a.severity] || 'cyan') + '">' + App.safe(a.severity) + '</span>' +
        '<span class="badge neutral">' + App.safe(a.tag || '') + '</span>' +
        (a.href ? '<a class="badge cyan" href="' + a.href + '">Open ' + App.icon('arrow-right') + '</a>' : '') +
        '</div></div></div>';
    }).join('') : '<div class="empty-state">' + App.icon('shield-check') + '<div>Everything is inside policy tolerance.</div></div>';
    App.drawer({
      title: 'Planning alerts', sub: C.scopeLabel(App.scope()) + ' · ' + C.entity(App.state.entityId).name,
      body: body,
      footer: '<button class="btn" id="markRead">Mark all read</button><button class="btn primary" id="closeAlerts">Done</button>'
    });
    App.on(App.byId('markRead'), 'click', function () {
      App.state.readAlerts = list.map(function (a) { return a.id; });
      App.save(); App.closeOverlay(); App.renderAll();
      App.toast('Alerts marked read', 'The badge clears across every page.', 'success');
    });
    App.on(App.byId('closeAlerts'), 'click', App.closeOverlay);
  };

  App.openUserMenu = function () {
    App.drawer({
      title: 'Megan Caldwell', sub: 'Chief Financial Officer · ' + D.org.name,
      body: '<div class="section-label">Session</div><div class="kv">' +
        '<span class="k">Reporting entity</span><span class="v">' + App.safe(C.entity(App.state.entityId).name) + '</span>' +
        '<span class="k">Scenario</span><span class="v">' + App.safe(App.scenario().name) + '</span>' +
        '<span class="k">Theme</span><span class="v">' + App.safe(App.state.theme) + '</span>' +
        '<span class="k">Period scope</span><span class="v">' + App.safe(C.scopeLabel(App.scope())) + '</span>' +
        '</div><div class="section-label">Data</div>' +
        '<div class="disclaimer">' + App.icon('info') + '<span>' + App.safe(D.disclaimer) + '</span></div>' +
        '<div class="section-label">Planning cadence</div>' +
        '<div class="insight cyan"><div class="insight-ico">' + App.icon('repeat') + '</div><div>' +
        '<div class="insight-title">' + App.safe(D.org.planningCadence) + '</div>' +
        '<div class="insight-text">Budget locked ' + App.safe(D.policy.budgetLockDate) +
        '. A full reforecast is triggered by a revenue miss greater than ' + App.safe(C.pct(D.policy.reforecastTrigger)) + '.</div>' +
        '</div></div>',
      footer: '<button class="btn danger" id="resetState">' + App.icon('rotate-ccw') + ' Reset workspace</button>' +
        '<button class="btn primary" id="closeUser">Close</button>'
    });
    App.on(App.byId('closeUser'), 'click', App.closeOverlay);
    App.on(App.byId('resetState'), 'click', function () { App.reset(); });
  };

  /* ------------------------------------------------------------ CSV/print -- */
  App.csv = function (filename, headers, rows) {
    var lines = [headers.join(',')].concat(rows.map(function (r) {
      return r.map(function (c) {
        var s = String(c === null || c === undefined ? '' : c);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }));
    var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
    App.toast('Export ready', filename, 'success');
  };
  App.print = function () { window.print(); };

  App.report = function () {
    var text = C.boardReport(App.state.entityId, App.scenario());
    App.modal({
      title: 'Board FP&A summary',
      sub: D.org.name + ' · ' + C.entity(App.state.entityId).name + ' · ' + App.scenario().name,
      body: '<div class="report-doc">' + App.safe(text) + '</div>',
      footer: '<button class="btn" id="printReport">' + App.icon('printer') + ' Print</button>' +
        '<button class="btn" id="copyReport">' + App.icon('copy') + ' Copy</button>' +
        '<button class="btn primary" id="closeReport">Close</button>'
    });
    App.on(App.byId('closeReport'), 'click', App.closeOverlay);
    App.on(App.byId('printReport'), 'click', function () { window.print(); });
    App.on(App.byId('copyReport'), 'click', function () {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(function () {
          App.toast('Copied', 'Board summary copied to the clipboard.', 'success');
        });
      } else App.toast('Clipboard unavailable', 'Use Print instead.', 'warn');
    });
  };

  /* ------------------------------------------------------------ components -- */
  App.kpiCard = function (o) {
    var accent = o.accent || 'var(--cyan)';
    var dim = o.dim || 'var(--cyan-dim)';
    return '<div class="kpi" style="--kpi-accent:' + accent + ';--kpi-dim:' + dim + '">' +
      '<div class="kpi-top"><span class="kpi-ico">' + App.icon(o.icon || 'activity') + '</span>' +
      '<span class="kpi-label">' + App.safe(o.label) + '</span></div>' +
      '<div class="kpi-value">' + o.value + (o.unit ? ' <small>' + App.safe(o.unit) + '</small>' : '') + '</div>' +
      '<div class="kpi-meta">' + (o.meta || '') + '</div>' +
      (o.sparkId ? '<div class="kpi-spark"><canvas id="' + o.sparkId + '"></canvas></div>' : '') +
      '</div>';
  };
  App.kpiGrid = function (id, cards) { App.html(id, cards.join('')); App.refreshIcons(); };

  App.insightList = function (id, list) {
    var h = list.map(function (i) {
      return '<div class="insight ' + (i.tone || 'cyan') + '">' +
        '<div class="insight-ico">' + App.icon(i.icon || 'sparkles') + '</div>' +
        '<div style="flex:1"><div class="insight-title">' + App.safe(i.title) + '</div>' +
        '<div class="insight-text">' + App.safe(i.text) + '</div>' +
        (i.metrics && i.metrics.length ? '<div class="insight-meta">' + i.metrics.map(function (m) {
          return '<span class="badge neutral">' + App.safe(m[0]) + ' <b class="num">' + App.safe(m[1]) + '</b></span>';
        }).join('') + '</div>' : '') +
        '</div></div>';
    }).join('');
    App.html(id, h);
    App.refreshIcons();
  };

  App.scopePicker = function (id, selected, onChange) {
    var opts = [
      ['qtd', 'QTD'], ['ytd', 'YTD'], ['q2', 'Q3 FY26'], ['fy', 'FY26']
    ];
    var el = App.byId(id);
    if (!el) return;
    el.className = 'segmented';
    el.innerHTML = opts.map(function (o) {
      return '<button data-scope="' + o[0] + '" class="' + (o[0] === selected ? 'selected' : '') + '">' + o[1] + '</button>';
    }).join('');
    App.qa('button', el).forEach(function (b) {
      App.on(b, 'click', function () {
        App.state.scope = b.getAttribute('data-scope');
        App.save();
        App.qa('button', el).forEach(function (x) { x.classList.remove('selected'); });
        b.classList.add('selected');
        if (onChange) onChange(App.state.scope); else App.renderAll();
      });
    });
  };

  /* ============================================================== copilot ==
     Rule-based: every answer is computed from the same engine as the pages.
     No external model, no network, nothing leaves the browser.              */
  App.copilot = (function () {
    var open = false;
    function ctx() { return { e: App.state.entityId, s: App.scenario(), scope: App.scope() }; }

    function reply(q) {
      var t = q.toLowerCase();
      var c = ctx();
      var k = C.kpis(c.e, c.s);
      var fc = k.views.forecast.totals, pl = k.views.plan.totals;

      if (/variance|why|explain|miss|q3/.test(t)) {
        var v = C.variance(c.e, c.s, /q3/.test(t) ? 'q2' : c.scope);
        var big = v.rows.filter(function (r) { return Math.abs(r.pct) > D.policy.varianceTolerance; })
          .sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); }).slice(0, 3);
        return {
          title: 'Variance drivers · ' + v.label,
          text: big.length
            ? 'Against plan for ' + v.label + ', the largest movements are ' +
              big.map(function (r) { return r.label + ' ' + C.signedMoney(r.diff) + ' (' + C.signedPct(r.pct) + ')'; }).join(', ') + '.'
            : 'Every line is inside the ±' + C.pct(D.policy.varianceTolerance, 1) + ' tolerance for ' + v.label + '.',
          metrics: [['Revenue', C.signedPct((v.rows[0] || {}).pct)], ['EBITDA', C.money(fc.ebitda)], ['Tolerance', '±' + C.pct(D.policy.varianceTolerance, 1)]],
          note: 'Policy: any line beyond tolerance is reviewed at the monthly performance meeting.',
          href: 'variance.html'
        };
      }
      if (/margin|gross|cogs|cost of service/.test(t)) {
        return {
          title: 'Margin bridge',
          text: 'Forecast gross margin is ' + C.pct(fc.gmPct) + ' versus a plan of ' + C.pct(pl.gmPct) +
            ' and a policy floor of ' + C.pct(D.policy.grossMarginFloor) + '. The Analytics Platform carries an 18% cost of services, so mix shift toward SaaS is the main tailwind; advisory delivery cost inflation is the main headwind.',
          metrics: [['GM', C.pct(fc.gmPct)], ['Plan', C.pct(pl.gmPct)], ['Floor', C.pct(D.policy.grossMarginFloor)]],
          href: 'pnl.html'
        };
      }
      if (/opex|department|spend|over budget|expense/.test(t)) {
        var over = [];
        D.departments.forEach(function (d) {
          var dv = fc.byDept[d.id] - pl.byDept[d.id];
          if (pl.byDept[d.id] && dv / pl.byDept[d.id] > D.policy.varianceTolerance) over.push(d.name + ' ' + C.signedPct(dv / pl.byDept[d.id]));
        });
        return {
          title: 'Operating expense position',
          text: 'FY26 opex is forecast at ' + C.money(fc.opex) + ' (' + C.pct(fc.opexPct) + ' of revenue) against a ceiling of ' +
            C.pct(D.policy.opexRatioCeiling) + '. ' + (over.length ? 'Over budget: ' + over.join(', ') + '.' : 'No department is outside tolerance.'),
          metrics: [['Opex', C.money(fc.opex)], ['Ratio', C.pct(fc.opexPct)], ['Ceiling', C.pct(D.policy.opexRatioCeiling)]],
          href: 'budget.html'
        };
      }
      if (/ebitda|profit|q4|outlook|net income|forecast/.test(t)) {
        return {
          title: 'Profitability outlook',
          text: 'FY26 EBITDA is forecast at ' + C.money(fc.ebitda) + ' (' + C.pct(fc.ebitdaPct) + '), net income ' +
            C.money(fc.net) + ' (' + C.pct(fc.netPct) + '). Q4 carries the seasonal advisory peak at ' +
            C.money(fc.quarters[3].revenue) + ' of revenue and ' + C.pct(fc.quarters[3].ebitdaPct) + ' EBITDA margin.',
          metrics: [['EBITDA', C.money(fc.ebitda)], ['Margin', C.pct(fc.ebitdaPct)], ['Q4 revenue', C.money(fc.quarters[3].revenue)]],
          href: 'forecast.html'
        };
      }
      if (/scenario|upside|downside|stress|compare|what if/.test(t)) {
        var sc = C.scenarioCompare(c.e);
        return {
          title: 'Scenario comparison',
          text: sc.rows.map(function (r) {
            return r.name + ': revenue ' + C.money(r.revenue) + ', EBITDA margin ' + C.pct(r.ebitdaPct) +
              (r.belowFloor ? ' (below policy floor)' : '');
          }).join('  ·  '),
          metrics: [['Spread', C.money(sc.rows[1].revenue - sc.rows[3].revenue)], ['Base', C.money(sc.rows[0].revenue)]],
          href: 'scenarios.html'
        };
      }
      if (/headcount|people|workforce|hire|hiring|attrition|fte/.test(t)) {
        var wf = C.workforce(c.e, c.s);
        return {
          title: 'Workforce position',
          text: 'Closing headcount is ' + C.num(wf.totalHead) + ' against a plan of ' + C.num(wf.planHead) +
            ' and a cap of ' + C.num(D.policy.headcountCap) + '. Total employee cost is ' + C.money(wf.totalComp) +
            ', annualised attrition ' + C.pct(wf.avgAttrition) + ', and ' + C.num(wf.openReqs) + ' requisitions remain open.',
          metrics: [['Headcount', C.num(wf.totalHead)], ['Rev/FTE', C.money(fc.revPerFte)], ['Open reqs', C.num(wf.openReqs)]],
          href: 'workforce.html'
        };
      }
      if (/benchmark|peer|quartile|industry/.test(t)) {
        var bm = C.benchmarkTable(c.e, c.s);
        return {
          title: 'Peer benchmarking',
          text: bm.map(function (b) {
            return b.metric + ' ' + b.ours.toFixed(1) + b.unit + ' vs median ' + b.median + b.unit + ' (' + b.band + ')';
          }).join('  ·  '),
          metrics: [['Metrics', String(bm.length)], ['Entity', C.entity(c.e).short]],
          note: 'Peer set: 24 US professional-services and SaaS groups with $120M–$400M revenue.'
        };
      }
      if (/board|report|summary|pack|cfo/.test(t)) {
        return {
          title: 'Board FP&A summary',
          text: 'FY26 revenue is tracking at ' + C.pct(k.attainment) + ' of plan (' + C.money(fc.revenue) + ' vs ' +
            C.money(pl.revenue) + '). YTD actuals are ' + C.signedPct(k.revenueYtdPct) + ' versus plan and ' +
            C.signedPct(k.revenueYoy) + ' year on year. EBITDA margin ' + C.pct(fc.ebitdaPct) + ', net margin ' + C.pct(fc.netPct) + '.',
          metrics: [['Attainment', C.pct(k.attainment)], ['EBITDA', C.money(fc.ebitda)], ['Net margin', C.pct(fc.netPct)]],
          action: 'report'
        };
      }
      if (/risk|alert|issue|policy|breach|tolerance/.test(t)) {
        var al = C.alerts(c.e, c.s);
        return {
          title: 'Open planning alerts',
          text: al.length ? al.slice(0, 4).map(function (a) { return '[' + a.severity + '] ' + a.title; }).join('  ·  ')
            : 'No open items outside policy tolerance.',
          metrics: [['Open', String(al.length)], ['Scenario', c.s.name]],
          action: 'alerts'
        };
      }
      return {
        title: 'FY26 tracking against budget',
        text: 'Revenue is forecast at ' + C.money(fc.revenue) + ' versus a plan of ' + C.money(pl.revenue) +
          ' (' + C.pct(k.attainment) + ' attainment). YTD actuals are ' + C.signedPct(k.revenueYtdPct) +
          ' versus plan. Gross margin ' + C.pct(fc.gmPct) + ', EBITDA margin ' + C.pct(fc.ebitdaPct) + '.',
        metrics: [['Attainment', C.pct(k.attainment)], ['YTD var', C.signedPct(k.revenueYtdPct)], ['YoY', C.signedPct(k.revenueYoy)]],
        note: 'Deterministic sample model — no ERP, HRIS, bank or AI service is connected.'
      };
    }

    function bubble(msg, isUser) {
      if (isUser) {
        return '<div class="msg user"><span class="msg-avatar">' + App.icon('user') + '</span>' +
          '<div class="msg-bubble">' + App.safe(msg) + '</div></div>';
      }
      return '<div class="msg"><span class="msg-avatar">' + App.icon('sparkles') + '</span>' +
        '<div class="msg-bubble"><b>' + App.safe(msg.title) + '</b>' + App.safe(msg.text) +
        (msg.metrics && msg.metrics.length ? '<div class="msg-metrics">' + msg.metrics.map(function (m) {
          return '<span class="msg-metric"><small>' + App.safe(m[0]) + '</small><b>' + App.safe(m[1]) + '</b></span>';
        }).join('') + '</div>' : '') +
        (msg.note ? '<div class="msg-note">' + App.safe(msg.note) + '</div>' : '') +
        (msg.href ? '<div style="margin-top:8px"><a class="badge cyan" href="' + msg.href + '">Open page ' + App.icon('arrow-right') + '</a></div>' : '') +
        (msg.action === 'report' ? '<div style="margin-top:8px"><button class="btn sm" data-act="report">' + App.icon('file-text') + ' Generate board summary</button></div>' : '') +
        (msg.action === 'alerts' ? '<div style="margin-top:8px"><button class="btn sm" data-act="alerts">' + App.icon('bell') + ' View alerts</button></div>' : '') +
        '</div></div>';
    }

    function render() {
      var host = App.byId('copilotHost');
      if (!host) return;
      if (!open) {
        host.innerHTML = '<button class="copilot-fab" id="copilotFab" aria-label="Open FP&A copilot">' + App.icon('sparkles') + '</button>';
        App.refreshIcons();
        App.on(App.byId('copilotFab'), 'click', function () { open = true; render(); });
        return;
      }
      var chips = D.copilotPrompts.slice(0, 5).map(function (p) {
        return '<button class="chip" data-prompt="' + App.safe(p) + '">' + App.safe(p) + '</button>';
      }).join('');
      host.innerHTML = '<div class="copilot-dock" role="dialog" aria-label="FP&A copilot">' +
        '<div class="copilot-head"><span class="copilot-orb">' + App.icon('sparkles') + '</span>' +
        '<div style="flex:1"><div class="copilot-name">FP&amp;A Copilot</div>' +
        '<div class="copilot-sub"><span class="live-dot"></span> Deterministic · computed in your browser</div></div>' +
        '<button class="icon-btn" id="copilotClear" title="Clear chat" aria-label="Clear chat">' + App.icon('eraser') + '</button>' +
        '<button class="icon-btn" id="copilotClose" title="Close" aria-label="Close copilot">' + App.icon('x') + '</button></div>' +
        '<div class="copilot-body" id="copilotBody"></div>' +
        '<div class="copilot-chips">' + chips + '</div>' +
        '<div class="copilot-input"><input id="copilotText" placeholder="Ask about the plan, variance, margin, scenarios…" aria-label="Ask the copilot">' +
        '<button class="send-btn" id="copilotSend" aria-label="Send">' + App.icon('arrow-up') + '</button></div>' +
        '</div>';
      App.refreshIcons();
      paint();
      App.on(App.byId('copilotClose'), 'click', function () { open = false; render(); });
      App.on(App.byId('copilotClear'), 'click', function () { App.state.chat = []; App.save(); paint(); });
      App.on(App.byId('copilotSend'), 'click', send);
      App.on(App.byId('copilotText'), 'keydown', function (e) { if (e.key === 'Enter') send(); });
      App.qa('.chip', host).forEach(function (b) {
        App.on(b, 'click', function () {
          var inp = App.byId('copilotText');
          if (inp) inp.value = b.getAttribute('data-prompt');
          send();
        });
      });
      var inp2 = App.byId('copilotText');
      if (inp2) inp2.focus();
    }

    function paint() {
      var body = App.byId('copilotBody');
      if (!body) return;
      if (!App.state.chat.length) {
        var c = ctx(), k = C.kpis(c.e, c.s);
        App.state.chat.push({
          user: false,
          data: {
            title: 'FP&A Copilot ready',
            text: 'I can explain the FY26 plan, variance drivers, margin movement, department spend, scenarios and workforce — all computed from the same deterministic model as the pages. Currently scoped to ' +
              C.entity(c.e).name + ', ' + c.s.name + ', ' + C.scopeLabel(c.scope) + '.',
            metrics: [['Attainment', C.pct(k.attainment)], ['EBITDA margin', C.pct(k.views.forecast.totals.ebitdaPct)]]
          }
        });
      }
      body.innerHTML = App.state.chat.map(function (m) { return bubble(m.user ? m.text : m.data, m.user); }).join('');
      App.refreshIcons();
      body.scrollTop = body.scrollHeight;
      App.qa('[data-act]', body).forEach(function (b) {
        App.on(b, 'click', function () {
          var a = b.getAttribute('data-act');
          if (a === 'report') App.report();
          if (a === 'alerts') App.openAlerts();
        });
      });
    }

    function send() {
      var inp = App.byId('copilotText');
      var q = inp ? inp.value.trim() : '';
      if (!q) return;
      App.state.chat.push({ user: true, text: q });
      var ans;
      try { ans = reply(q); } catch (e) {
        ans = { title: 'Could not compute that', text: 'Try a question about budget attainment, variance, margin, opex, EBITDA, scenarios, workforce or benchmarks.', metrics: [] };
      }
      App.state.chat.push({ user: false, data: ans });
      if (App.state.chat.length > 40) App.state.chat = App.state.chat.slice(-40);
      App.save();
      if (inp) inp.value = '';
      paint();
    }

    return {
      toggle: function () { open = !open; render(); },
      render: function () { render(); },
      isOpen: function () { return open; }
    };
  })();

  /* ================================================================== boot = */
  App.boot = function (opts) {
    opts = opts || {};
    App.load();
    App.renderSidebar(opts.active);
    App.renderTopbar();
    App.renderContext(opts.crumb || App.pageTitle(opts.active));
    document.title = (App.pageTitle(opts.active) || 'FP&A Planning') + ' · FPA AI';
    var foot = App.byId('pageFooter');
    if (foot) {
      foot.innerHTML = App.icon('info') + '<span>' + App.safe(D.disclaimer) + '</span>' +
        '<span style="margin-left:auto" class="num">' + App.safe(D.org.fiscalYear) + ' · ' + App.safe(D.org.hq) + '</span>';
      App.refreshIcons();
    }
    var host = document.createElement('div');
    host.id = 'copilotHost';
    document.body.appendChild(host);
    App.copilot.render();
    if (opts.render) App.register(opts.render);
    App.renderAll();
    App.refreshIcons();
  };

  return App;
})();









