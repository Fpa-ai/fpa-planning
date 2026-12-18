/* FPA AI — FP&A Planning Studio · Variance Analysis page */
(function () {
  'use strict';
  var D = window.FPD, C = window.FPC, A = window.FPApp, X = window.FPCharts;

  var MODES = [
    { id: 'actual-plan', label: 'Actual vs plan', base: 'plan', comp: 'actual', baseLabel: 'Plan', compLabel: 'Actual' },
    { id: 'fc-plan', label: 'Forecast vs plan', base: 'plan', comp: 'forecast', baseLabel: 'Plan', compLabel: 'Forecast' },
    { id: 'actual-prior', label: 'Actual vs FY25', base: 'prior', comp: 'actual', baseLabel: 'FY2025', compLabel: 'Actual' }
  ];
  var mode = MODES[0];

  function result() { return C.variance(A.state.entityId, A.scenario(), A.scope(), mode.base, mode.comp); }
  function findRow(res, id) { return res.rows.filter(function (r) { return r.id === id; })[0]; }

  function renderComparePicker() {
    var el = A.byId('comparePicker');
    el.className = 'segmented';
    el.innerHTML = MODES.map(function (m) {
      return '<button data-mode="' + m.id + '" class="' + (m.id === mode.id ? 'selected' : '') + '">' + m.label + '</button>';
    }).join('');
    A.qa('button', el).forEach(function (b) {
      A.on(b, 'click', function () {
        mode = MODES.filter(function (m) { return m.id === b.getAttribute('data-mode'); })[0];
        renderComparePicker();
        render();
      });
    });
  }

  function renderKpis() {
    var res = result();
    var rev = findRow(res, 'revenue'), eb = findRow(res, 'ebitda'), op = findRow(res, 'opex');
    var outside = res.rows.filter(function (r) { return r.tolerance; }).length;
    A.kpiGrid('kpiGrid', [
      A.kpiCard({ icon: 'coins', label: 'Revenue variance', value: C.signedMoney(rev.diff),
        meta: '<span>' + C.signedPct(rev.pct) + ' vs ' + mode.baseLabel + '</span><span class="badge ' + (rev.fav >= 0 ? 'green' : 'red') + '">' + (rev.fav >= 0 ? 'Favourable' : 'Unfavourable') + '</span>',
        accent: rev.fav >= 0 ? 'var(--green)' : 'var(--red)', dim: rev.fav >= 0 ? 'var(--green-dim)' : 'var(--red-dim)' }),
      A.kpiCard({ icon: 'activity', label: 'EBITDA variance', value: C.signedMoney(eb.diff),
        meta: '<span>' + C.signedPct(eb.pct) + ' vs ' + mode.baseLabel + '</span><span class="badge ' + (eb.fav >= 0 ? 'green' : 'red') + '">' + (eb.fav >= 0 ? 'Favourable' : 'Unfavourable') + '</span>',
        accent: 'var(--teal)', dim: 'rgba(45,212,191,.14)' }),
      A.kpiCard({ icon: 'wallet', label: 'Opex variance', value: C.signedMoney(op.diff),
        meta: '<span>' + C.signedPct(op.pct) + ' vs ' + mode.baseLabel + '</span><span class="badge ' + (op.fav >= 0 ? 'green' : 'red') + '">' + (op.fav >= 0 ? 'Under budget' : 'Over budget') + '</span>',
        accent: 'var(--amber)', dim: 'var(--amber-dim)' }),
      A.kpiCard({ icon: 'alert-triangle', label: 'Lines outside tolerance', value: String(outside),
        meta: '<span>tolerance ±' + C.pct(D.policy.varianceTolerance, 1) + '</span><span>' + res.label + '</span>',
        accent: outside ? 'var(--red)' : 'var(--green)', dim: outside ? 'var(--red-dim)' : 'var(--green-dim)' }),
      A.kpiCard({ icon: 'git-compare-arrows', label: 'Largest movement', value: C.money(Math.abs(res.rows.slice().sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); })[0].diff)),
        meta: '<span>' + A.safe(res.rows.slice().sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); })[0].label) + '</span>' ,
        accent: 'var(--violet)', dim: 'var(--violet-dim)' })
    ]);
  }

  function renderTable() {
    var res = result();
    A.html('varLabel', mode.compLabel + ' vs ' + mode.baseLabel + ' · ' + res.label);
    var h = '<thead><tr><th>Line item</th><th class="r">' + mode.baseLabel + '</th><th class="r">' + mode.compLabel + '</th>' +
      '<th class="r">Variance</th><th class="r">Variance %</th><th>Status</th></tr></thead><tbody>';
    res.rows.forEach(function (r) {
      var tone = r.status === 'red' ? 'red' : (r.status === 'amber' ? 'amber' : 'green');
      var cls = r.kind === 'seg' || r.kind === 'dept' ? ' style="padding-left:26px"' : '';
      h += '<tr class="clickable" data-line="' + r.id + '"><td class="cell-main"' + cls + '>' + A.safe(r.label) + '</td>' +
        '<td class="r">' + C.money(r.base) + '</td><td class="r">' + C.money(r.comp) + '</td>' +
        '<td class="r ' + (r.fav >= 0 ? 'pos' : 'neg') + '">' + C.signedMoney(r.diff) + '</td>' +
        '<td class="r ' + (r.fav >= 0 ? 'pos' : 'neg') + '">' + C.signedPct(r.pct) + '</td>' +
        '<td><span class="badge ' + tone + '">' + (tone === 'red' ? 'Outside' : tone === 'amber' ? 'Watch' : 'Within') + '</span></td></tr>';
    });
    h += '</tbody>';
    A.html('varTable', h);

    var totalFav = res.rows.filter(function (r) { return r.id === 'ebitda'; })[0];
    A.html('varFoot', '<span>' + res.label + '</span><span>·</span>' +
      '<span>EBITDA ' + C.signedMoney(totalFav.diff) + ' vs ' + mode.baseLabel + '</span><span>·</span>' +
      '<span>Click a line for the monthly bridge</span>');

    A.qa('#varTable tr[data-line]').forEach(function (tr) {
      A.on(tr, 'click', function () { openLine(tr.getAttribute('data-line')); });
    });
    A.refreshIcons();
  }

  function openLine(id) {
    var res = result();
    var def = C.lineDefs.filter(function (d) { return d.id === id; })[0];
    if (!def) return;
    var r0 = C.scopeRange(A.scope());
    var rows = '';
    var from = r0[0], to = r0[1];
    for (var m = from; m <= to; m++) {
      var b = C.lineValue(res.base, def, m, m);
      var c = C.lineValue(res.comp, def, m, m);
      var d = c - b, p = b ? d / Math.abs(b) : 0;
      rows += '<div class="list-row"><div class="list-ico">' + A.icon('calendar') + '</div>' +
        '<div class="list-main"><div class="list-title">' + D.monthsLong[m] + ' 2026</div>' +
        '<div class="list-sub">' + mode.baseLabel + ' ' + C.moneyFull(b) + ' · ' + mode.compLabel + ' ' + C.moneyFull(c) + '</div></div>' +
        '<div class="list-right"><div class="list-value ' + (r0[0] === r0[1] ? '' : ((def.cost ? -d : d) >= 0 ? 'pos' : 'neg')) + '">' + C.signedMoney(d) + '</div>' +
        '<div class="list-note">' + C.signedPct(p) + '</div></div></div>';
    }
    var totalB = C.lineValue(res.base, def, from, to), totalC = C.lineValue(res.comp, def, from, to);
    var body = '<div class="section-label">Period · ' + res.label + '</div><div class="kv">' +
      '<span class="k">' + def.label + ' (' + mode.baseLabel + ')</span><span class="v">' + C.moneyFull(totalB) + '</span>' +
      '<span class="k">' + def.label + ' (' + mode.compLabel + ')</span><span class="v">' + C.moneyFull(totalC) + '</span>' +
      '<span class="k">Variance</span><span class="v ' + ((def.cost ? -1 : 1) * (totalC - totalB) >= 0 ? 'pos' : 'neg') + '">' + C.signedMoney(totalC - totalB) + '</span>' +
      '<span class="k">Variance %</span><span class="v">' + C.signedPct(totalB ? (totalC - totalB) / Math.abs(totalB) : 0) + '</span>' +
      '<span class="k">Policy tolerance</span><span class="v">±' + C.pct(D.policy.varianceTolerance, 1) + '</span>' +
      '</div><div class="section-label">Monthly detail</div>' + rows;
    A.drawer({ title: def.label, sub: mode.compLabel + ' vs ' + mode.baseLabel + ' · ' + C.entity(A.state.entityId).name, body: body,
      footer: '<button class="btn primary" id="closeLine">Close</button>' });
    A.on(A.byId('closeLine'), 'click', A.closeOverlay);
  }

  function renderPvm() {
    var pvm = C.pvm(A.state.entityId, A.scenario(), A.scope());
    var th = X.theme();
    X.stackedBar('pvmChart', {
      labels: pvm.map(function (p) { return p.name; }),
      datasets: [
        { label: 'Price', data: pvm.map(function (p) { return p.price; }), color: th.cyan, stack: 'pvm' },
        { label: 'Volume', data: pvm.map(function (p) { return p.volume; }), color: th.green, stack: 'pvm' },
        { label: 'Mix', data: pvm.map(function (p) { return p.mix; }), color: th.violet, stack: 'pvm' }
      ],
      yTick: function (v) { return C.money(v); },
      tooltipCallbacks: { label: function (c) { return ' ' + c.dataset.label + ': ' + C.signedMoney(c.parsed.y); } }
    });

    var h = '<thead><tr><th>Stream</th><th class="r">Plan</th><th class="r">Actual</th><th class="r">Variance</th>' +
      '<th class="r">Price</th><th class="r">Volume</th><th class="r">Mix</th></tr></thead><tbody>';
    pvm.forEach(function (p) {
      h += '<tr><td class="cell-main">' + A.safe(p.name) + '</td><td class="r">' + C.money(p.plan) + '</td>' +
        '<td class="r">' + C.money(p.actual) + '</td><td class="r ' + (p.diff >= 0 ? 'pos' : 'neg') + '">' + C.signedMoney(p.diff) + '</td>' +
        '<td class="r">' + C.signedMoney(p.price) + '</td><td class="r">' + C.signedMoney(p.volume) + '</td>' +
        '<td class="r">' + C.signedMoney(p.mix) + '</td></tr>';
    });
    var tp = pvm.reduce(function (a, p) { return a + p.plan; }, 0);
    var ta = pvm.reduce(function (a, p) { return a + p.actual; }, 0);
    h += '<tr class="total"><td class="cell-main">Total revenue</td><td class="r">' + C.money(tp) + '</td>' +
      '<td class="r">' + C.money(ta) + '</td><td class="r ' + (ta - tp >= 0 ? 'pos' : 'neg') + '">' + C.signedMoney(ta - tp) + '</td>' +
      '<td class="r">' + C.signedMoney(pvm.reduce(function (a, p) { return a + p.price; }, 0)) + '</td>' +
      '<td class="r">' + C.signedMoney(pvm.reduce(function (a, p) { return a + p.volume; }, 0)) + '</td>' +
      '<td class="r">' + C.signedMoney(pvm.reduce(function (a, p) { return a + p.mix; }, 0)) + '</td></tr></tbody>';
    A.html('pvmTable', h);
  }

  function renderAlerts() {
    var res = result();
    var items = res.rows.filter(function (r) { return r.tolerance; }).sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); });
    if (!items.length) {
      A.html('alertList', '<div class="empty-state">' + A.icon('shield-check') + '<div>Every line is inside the ±' + C.pct(D.policy.varianceTolerance, 1) + ' tolerance.</div></div>');
      return;
    }
    A.html('alertList', items.slice(0, 6).map(function (r) {
      var tone = r.status === 'red' ? 'red' : 'amber';
      return '<div class="insight ' + tone + '"><div class="insight-ico">' + A.icon('git-compare-arrows') + '</div>' +
        '<div style="flex:1"><div class="insight-title">' + A.safe(r.label) + ' ' + C.signedPct(r.pct) + '</div>' +
        '<div class="insight-text">' + mode.compLabel + ' is ' + C.signedMoney(r.diff) + ' versus ' + mode.baseLabel +
        ' for ' + res.label + '. ' + (r.fav >= 0 ? 'Favourable movement.' : 'Requires an action plan.') + '</div>' +
        '<div class="insight-meta"><span class="badge ' + (tone === 'red' ? 'red' : 'amber') + '">' + (tone === 'red' ? 'Outside' : 'Watch') + '</span>' +
        '<span class="badge neutral">Tolerance ±' + C.pct(D.policy.varianceTolerance, 1) + '</span></div></div></div>';
    }).join(''));
    A.refreshIcons();
  }

  function render() {
    renderKpis();
    renderTable();
    renderPvm();
    renderAlerts();
    A.html('discText', D.disclaimer);
    A.refreshIcons();
  }

  A.boot({ active: 'variance', crumb: 'Variance Analysis', render: render });
  A.scopePicker('scopePicker', A.scope());
  renderComparePicker();

  A.on(A.byId('exportBtn'), 'click', function () {
    var res = result();
    A.csv('fpa-variance.csv',
      ['Line', 'Kind', mode.baseLabel, mode.compLabel, 'Variance', 'Variance %', 'Status'],
      res.rows.map(function (r) {
        return [r.label, r.kind, Math.round(r.base), Math.round(r.comp), Math.round(r.diff),
          (r.pct * 100).toFixed(1), r.status];
      }));
  });
  A.on(A.byId('reportBtn'), 'click', A.report);
})();
