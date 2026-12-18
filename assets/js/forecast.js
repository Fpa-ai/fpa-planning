/* FPA AI — FP&A Planning Studio · Rolling Forecast page */
(function () {
  'use strict';
  var D = window.FPD, C = window.FPC, A = window.FPApp, X = window.FPCharts;

  function rolling() { return C.rolling(A.state.entityId, A.scenario()); }

  function renderKpis() {
    var r = rolling(), k = C.kpis(A.state.entityId, A.scenario());
    var fc = k.views.forecast.totals, pl = k.views.plan.totals;
    A.kpiGrid('kpiGrid', [
      A.kpiCard({ icon: 'coins', label: 'FY26 revenue outlook', value: C.money(r.fy26),
        meta: '<span>plan ' + C.money(pl.revenue) + '</span>' + A.delta(k.attainment - 1, C.signedPct(k.attainment - 1)),
        accent: 'var(--cyan)', dim: 'var(--cyan-dim)', sparkId: 'rfRev' }),
      A.kpiCard({ icon: 'calendar-range', label: 'FY27 H1 carry-forward', value: C.money(r.fy27h1),
        meta: '<span>exit run-rate ' + C.money(r.exitArr) + '/yr</span>',
        accent: 'var(--violet)', dim: 'var(--violet-dim)', sparkId: 'rfH1' }),
      A.kpiCard({ icon: 'activity', label: 'FY26 EBITDA', value: C.money(fc.ebitda), unit: C.pct(fc.ebitdaPct),
        meta: '<span>floor ' + C.pct(D.policy.ebitdaMarginFloor) + '</span><span class="badge ' + (fc.ebitdaPct >= D.policy.ebitdaMarginFloor ? 'green' : 'red') + '">' + (fc.ebitdaPct >= D.policy.ebitdaMarginFloor ? 'Within' : 'Below') + '</span>',
        accent: 'var(--teal)', dim: 'rgba(45,212,191,.14)', sparkId: 'rfEb' }),
      A.kpiCard({ icon: 'target', label: 'Forecast accuracy', value: C.pct(k.accuracy / 100),
        meta: '<span>L4 checkpoint</span><span class="badge green">Top quartile</span>',
        accent: 'var(--green)', dim: 'var(--green-dim)' }),
      A.kpiCard({ icon: 'users', label: 'Closing headcount', value: C.num(fc.headcount),
        meta: '<span>plan ' + C.num(pl.headcount) + '</span><span>rev/FTE ' + C.money(fc.revPerFte) + '</span>',
        accent: 'var(--amber)', dim: 'var(--amber-dim)', sparkId: 'rfHc' })
    ]);
    var th = X.theme();
    X.spark('rfRev', r.months.map(function (m) { return m.revenue; }), th.cyan);
    X.spark('rfH1', r.months.slice(12).map(function (m) { return m.revenue; }), th.violet);
    X.spark('rfEb', r.months.map(function (m) { return m.ebitda; }), th.teal);
    X.spark('rfHc', r.months.map(function (m) { return m.headcount; }), th.amber);
  }

  function renderChart() {
    var r = rolling(), th = X.theme();
    var labels = r.months.map(function (m) { return m.label + ' ' + m.fy.slice(2); });
    X.bar('rollChart', {
      labels: labels,
      datasets: [
        { label: 'Revenue', data: r.months.map(function (m) { return m.revenue; }), color: th.cyan, order: 3 },
        { label: 'EBITDA', data: r.months.map(function (m) { return m.ebitda; }), color: th.teal, order: 2, type: 'line' }
      ],
      yTick: function (v) { return C.money(v); },
      tooltipCallbacks: { label: function (c) { return ' ' + c.dataset.label + ': ' + C.money(c.parsed.y); } }
    });
    A.html('rollFoot', '<span>FY26 outlook <b class="num">' + C.money(r.fy26) + '</b></span><span>·</span>' +
      '<span>FY27 H1 <b class="num">' + C.money(r.fy27h1) + '</b></span><span>·</span>' +
      '<span>Exit run-rate <b class="num">' + C.money(r.exitArr) + '</b> annualised</span><span>·</span>' +
      '<span>' + C.scopeLabel(A.scope()) + '</span>');
  }

  function renderCheckpoints() {
    A.html('checkpointList', D.checkpoints.map(function (c) {
      var tone = c.accuracy >= 92 ? 'green' : (c.accuracy >= 86 ? 'amber' : 'red');
      return '<div class="insight ' + tone + '">' +
        '<div class="insight-ico">' + A.icon(c.locked ? 'lock' : 'radio') + '</div>' +
        '<div style="flex:1"><div class="insight-title">' + A.safe(c.label) +
          ' <span class="badge ' + (c.locked ? 'neutral' : 'cyan') + '">' + (c.locked ? 'Locked' : 'Open') + '</span></div>' +
        '<div class="insight-text">' + A.safe(c.note) + '</div>' +
        '<div class="meter-row" style="margin-top:7px"><div class="meter ' + tone + '"><span style="width:' + c.accuracy + '%"></span></div>' +
        '<span class="meter-val">' + c.accuracy.toFixed(1) + '%</span></div></div></div>';
    }).join(''));
    A.refreshIcons();
  }

  function renderQuality() {
    var k = C.kpis(A.state.entityId, A.scenario());
    var v = C.variance(A.state.entityId, A.scenario(), 'ytd', 'plan', 'actual');
    var outside = v.rows.filter(function (r) { return r.tolerance; }).length;
    var worst = v.rows.slice().sort(function (a, b) { return Math.abs(b.pct) - Math.abs(a.pct); })[0];
    var items = [
      { ok: k.accuracy >= 90, title: 'Forecast accuracy', text: 'L4 accuracy is ' + C.pct(k.accuracy / 100) + ' against a peer median of 84.0%.' },
      { ok: outside === 0, title: 'Lines outside tolerance', text: outside + ' line(s) beyond the ±' + C.pct(D.policy.varianceTolerance, 1) + ' YTD tolerance.' },
      { ok: Math.abs(worst.pct) < D.policy.varianceTolerance * 2, title: 'Largest YTD variance', text: worst.label + ' at ' + C.signedPct(worst.pct) + ' versus plan.' },
      { ok: k.attainment >= 1 - D.policy.reforecastTrigger, title: 'Reforecast trigger', text: 'Attainment ' + C.pct(k.attainment) + '; a full reforecast is required below ' + C.pct(1 - D.policy.reforecastTrigger) + '.' }
    ];
    A.html('qualityList', items.map(function (i) {
      return '<div class="insight ' + (i.ok ? 'green' : 'amber') + '"><div class="insight-ico">' + A.icon(i.ok ? 'check-circle-2' : 'alert-triangle') + '</div>' +
        '<div style="flex:1"><div class="insight-title">' + A.safe(i.title) + '</div><div class="insight-text">' + A.safe(i.text) + '</div></div></div>';
    }).join(''));
    A.refreshIcons();
  }

  function renderTable() {
    var r = rolling();
    var h = '<thead><tr><th class="row-label">Period</th><th class="num">Revenue</th><th class="num">Gross margin</th>' +
      '<th class="num">EBITDA</th><th class="num">EBITDA %</th><th class="num">Net income</th><th class="num">Headcount</th><th>State</th></tr></thead><tbody>';
    r.months.forEach(function (m) {
      var st = m.state === 'rolling' ? 'forecast' : (m.state === 'actual' ? 'actual' : (m.state === 'in-flight' ? 'inflight' : 'forecast'));
      var cls = m.state === 'actual' ? 'green' : (m.state === 'in-flight' ? 'amber' : 'violet');
      h += '<tr><td class="row-label">' + m.label + ' ' + m.fy + '</td>' +
        '<td class="num">' + C.money(m.revenue) + '</td><td class="num">' + C.pct(m.gmPct) + '</td>' +
        '<td class="num">' + C.money(m.ebitda) + '</td><td class="num">' + C.pct(m.revenue ? m.ebitda / m.revenue : 0) + '</td>' +
        '<td class="num">' + C.money(m.net) + '</td><td class="num">' + C.num(m.headcount) + '</td>' +
        '<td><span class="badge ' + cls + '">' + (m.state === 'rolling' ? 'Rolling' : m.state) + '</span></td></tr>';
      if (m.m === 11) {
        h += '<tr class="total"><td class="row-label">FY2026 outlook</td><td class="num">' + C.money(r.fy26) + '</td>' +
          '<td class="num">' + C.pct(C.kpis(A.state.entityId, A.scenario()).views.forecast.totals.gmPct) + '</td>' +
          '<td class="num">' + C.money(C.kpis(A.state.entityId, A.scenario()).views.forecast.totals.ebitda) + '</td>' +
          '<td class="num">' + C.pct(C.kpis(A.state.entityId, A.scenario()).views.forecast.totals.ebitdaPct) + '</td>' +
          '<td class="num">' + C.money(C.kpis(A.state.entityId, A.scenario()).views.forecast.totals.net) + '</td>' +
          '<td class="num">' + C.num(C.kpis(A.state.entityId, A.scenario()).views.forecast.totals.headcount) + '</td>' +
          '<td><span class="badge cyan">Outlook</span></td></tr>';
      }
      if (m.m === 5 && m.fy === 'FY27') {
        h += '<tr class="total"><td class="row-label">FY2027 H1</td><td class="num">' + C.money(r.fy27h1) + '</td>' +
          '<td class="num">—</td><td class="num">' + C.money(r.months.slice(12).reduce(function (a, x) { return a + x.ebitda; }, 0)) + '</td>' +
          '<td class="num">—</td><td class="num">—</td><td class="num">' + C.num(r.months[17].headcount) + '</td>' +
          '<td><span class="badge violet">Rolling</span></td></tr>';
      }
    });
    h += '</tbody>';
    A.html('rollTable', h);
    A.html('tableFoot', '<span>18 months from Jan 2026</span><span>·</span><span>Forecast built from the same driver model as the budget</span>');
  }

  function render() {
    renderKpis();
    renderChart();
    renderCheckpoints();
    renderQuality();
    renderTable();
    A.html('discText', D.disclaimer);
    A.refreshIcons();
  }

  A.boot({ active: 'forecast', crumb: 'Rolling Forecast', render: render });
  A.scopePicker('scopePicker', A.scope());

  A.on(A.byId('exportBtn'), 'click', function () {
    var r = rolling();
    A.csv('fpa-rolling-forecast.csv',
      ['Period', 'FY', 'Week state', 'Revenue', 'Gross margin %', 'EBITDA', 'Net income', 'Headcount'],
      r.months.map(function (m) {
        return [m.label + ' ' + m.fy, m.fy, m.state, Math.round(m.revenue), (m.gmPct * 100).toFixed(1),
          Math.round(m.ebitda), Math.round(m.net), m.headcount];
      }));
  });
  A.on(A.byId('tableCsvBtn'), 'click', function () {
    var r = rolling();
    A.csv('fpa-rolling-table.csv',
      ['Period', 'Revenue', 'Gross margin %', 'EBITDA', 'EBITDA %', 'Net income', 'Headcount', 'State'],
      r.months.map(function (m) {
        return [m.label + ' ' + m.fy, Math.round(m.revenue), (m.gmPct * 100).toFixed(1), Math.round(m.ebitda),
          (m.revenue ? (m.ebitda / m.revenue * 100) : 0).toFixed(1), Math.round(m.net), m.headcount, m.state];
      }));
  });
  A.on(A.byId('printBtn'), 'click', A.print);
  A.on(A.byId('reportBtn'), 'click', A.report);
})();
