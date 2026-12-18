/* FPA AI — FP&A Planning Studio · Planning Overview page */
(function () {
  'use strict';
  var D = window.FPD, C = window.FPC, A = window.FPApp, X = window.FPCharts;

  function render() {
    var e = A.state.entityId, s = A.scenario();
    var k = C.kpis(e, s);
    var v = k.views, fc = v.forecast.totals, pl = v.plan.totals;
    var t = X.theme();

    A.kpiGrid('kpiGrid', [
      A.kpiCard({ icon: 'coins', label: 'Revenue YTD actual', value: C.money(k.revenueYtd),
        meta: A.delta(k.revenueYtdPct) + '<span>vs plan</span>' + A.delta(k.revenueYoy) + '<span>vs FY25</span>',
        accent: 'var(--cyan)', dim: 'var(--cyan-dim)', sparkId: 'spRev' }),
      A.kpiCard({ icon: 'target', label: 'Plan attainment', value: C.pct(k.attainment),
        meta: '<span>FY26 ' + C.money(k.fyRevenue) + '</span><span class="badge ' + (k.attainment >= 1 ? 'green' : 'amber') + '">' + C.signedMoney(k.fyVar) + '</span>',
        accent: 'var(--violet)', dim: 'var(--violet-dim)', sparkId: 'spAtt' }),
      A.kpiCard({ icon: 'percent', label: 'Gross margin', value: C.pct(k.gmFc),
        meta: '<span>YTD ' + C.pct(k.gmYtd) + '</span><span>floor ' + C.pct(D.policy.grossMarginFloor) + '</span>',
        accent: fc.gmPct >= D.policy.grossMarginFloor ? 'var(--green)' : 'var(--red)',
        dim: fc.gmPct >= D.policy.grossMarginFloor ? 'var(--green-dim)' : 'var(--red-dim)', sparkId: 'spGm' }),
      A.kpiCard({ icon: 'activity', label: 'EBITDA', value: C.money(k.ebitdaFc), unit: C.pct(k.ebitdaPctFc),
        meta: '<span>YTD ' + C.money(k.ebitdaYtd) + '</span>' + A.delta(k.ebitdaPctFc - pl.ebitdaPct, C.signedPct(k.ebitdaPctFc - pl.ebitdaPct)),
        accent: 'var(--teal)', dim: 'rgba(45,212,191,.14)', sparkId: 'spEb' }),
      A.kpiCard({ icon: 'wallet', label: 'Operating expenses', value: C.money(fc.opex), unit: C.pct(fc.opexPct),
        meta: '<span>ceiling ' + C.pct(D.policy.opexRatioCeiling) + '</span><span class="badge ' + (fc.opexPct > D.policy.opexRatioCeiling ? 'red' : 'green') + '">' + (fc.opexPct > D.policy.opexRatioCeiling ? 'Above' : 'Within') + '</span>',
        accent: 'var(--amber)', dim: 'var(--amber-dim)', sparkId: 'spOp' }),
      A.kpiCard({ icon: 'users', label: 'Headcount', value: C.num(k.headcount),
        meta: '<span>plan ' + C.num(k.headcountPlan) + '</span><span>rev/FTE ' + C.money(fc.revPerFte) + '</span>',
        accent: 'var(--blue)', dim: 'rgba(96,165,250,.14)', sparkId: 'spHc' })
    ]);
    X.spark('spRev', k.series.revenue, t.cyan, { labels: D.months });
    X.spark('spAtt', k.series.fcRevenue.map(function (x, i) { return k.series.planRevenue[i] ? x / k.series.planRevenue[i] * 100 : 0; }), t.violet, { labels: D.months });
    X.spark('spGm', k.series.gm, t.green, { labels: D.months });
    X.spark('spEb', k.series.ebitda, t.teal, { labels: D.months });
    X.spark('spOp', k.series.opex, t.amber, { labels: D.months });
    X.spark('spHc', k.series.headcount, t.blue, { labels: D.months });

    A.html('periodRibbon', v.actual.months.map(function (m) {
      var cls = m.m <= D.closedThrough ? 'actual' : (m.m === D.currentMonth ? 'budget' : 'forecast');
      var val = m.m <= D.closedThrough ? m.revenueTotal : v.forecast.months[m.m].revenueTotal;
      var pv = v.plan.months[m.m].revenueTotal;
      var d = pv ? (val - pv) / pv : 0;
      return '<button class="period-chip ' + cls + (m.m === D.currentMonth ? ' selected' : '') + '" data-m="' + m.m + '">' +
        '<div class="pc-label">' + m.label + '</div><div class="pc-value">' + C.money(val) + '</div>' +
        '<div class="pc-sub ' + (d >= 0 ? 'pos' : 'neg') + '">' + C.signedPct(d) + ' vs plan</div></button>';
    }).join(''));
    A.qa('#periodRibbon .period-chip').forEach(function (b) {
      A.on(b, 'click', function () {
        A.qa('#periodRibbon .period-chip').forEach(function (x) { x.classList.remove('selected'); });
        b.classList.add('selected');
        openMonth(parseInt(b.getAttribute('data-m'), 10));
      });
    });

    X.line('revChart', {
      labels: D.months,
      datasets: [
        { label: 'Actual', data: v.actual.months.map(function (m) { return m.m <= D.closedThrough ? m.revenueTotal : null; }), color: t.green, width: 2.4, fill: true, pointRadius: 3 },
        { label: 'Latest estimate', data: v.forecast.months.map(function (m) { return m.m > D.closedThrough ? m.revenueTotal : null; }), color: t.violet, width: 2.4, dash: [5, 4], pointRadius: 3 },
        { label: 'Plan', data: k.series.planRevenue, color: t.cyan, width: 1.8, dash: [3, 3] },
        { label: 'FY2025', data: k.series.priorRevenue, color: t.faint, width: 1.4, dash: [2, 4] }
      ],
      yTick: function (val) { return C.money(val); },
      tooltipCallbacks: { label: function (c) { return ' ' + c.dataset.label + ': ' + C.money(c.parsed.y); } }
    });
    A.html('revFoot', '<span>Closed through ' + D.monthsLong[D.closedThrough] + ' 2026</span><span>·</span>' +
      '<span>FY26 outlook <b class="num">' + C.money(fc.revenue) + '</b></span><span>·</span>' +
      '<span>Plan <b class="num">' + C.money(pl.revenue) + '</b></span><span>·</span>' +
      '<span>Attainment <b class="num ' + (k.attainment >= 1 ? 'pos' : 'neg') + '">' + C.pct(k.attainment) + '</b></span>');

    var br = C.bridge(e, s);
    X.waterfall('bridgeChart', { steps: br.steps, format: function (val) { return C.money(val); }, yTick: function (val) { return C.money(val); } });

    X.doughnut('mixChart', {
      labels: D.segments.map(function (x) { return x.name; }),
      data: D.segments.map(function (x) { return fc.bySeg[x.id]; }),
      colors: D.segments.map(function (x) { return x.hex; }),
      tooltipCallbacks: { label: function (c) { return ' ' + c.label + ': ' + C.money(c.parsed) + ' (' + (c.parsed / fc.revenue * 100).toFixed(1) + '%)'; } }
    });
    var best = D.segments.slice().sort(function (a, b) {
      return (fc.bySeg[b.id] - pl.bySeg[b.id]) / pl.bySeg[b.id] - (fc.bySeg[a.id] - pl.bySeg[a.id]) / pl.bySeg[a.id];
    })[0];
    A.html('mixFoot', '<span>Strongest vs plan: <b>' + A.safe(best.name) + '</b></span><span>·</span><span>' +
      A.safe(C.signedPct((fc.bySeg[best.id] - pl.bySeg[best.id]) / pl.bySeg[best.id])) + '</span>');

    var rows = '<thead><tr><th class="row-label">Quarter</th><th class="num">Revenue</th><th class="num">vs plan</th>' +
      '<th class="num">Gross margin</th><th class="num">EBITDA</th><th class="num">EBITDA %</th><th>State</th></tr></thead><tbody>';
    fc.quarters.forEach(function (q, i) {
      var pq = pl.quarters[i];
      var dv = pq.revenue ? (q.revenue - pq.revenue) / pq.revenue : 0;
      var heat = Math.abs(dv) > D.policy.varianceTolerance ? (dv >= 0 ? 'heat-pos' : 'heat-neg') : '';
      rows += '<tr><td class="row-label">' + q.label + '</td><td class="num">' + C.money(q.revenue) + '</td>' +
        '<td class="num ' + heat + '">' + C.signedPct(dv) + '</td><td class="num">' + C.pct(q.gmPct) + '</td>' +
        '<td class="num">' + C.money(q.ebitda) + '</td><td class="num">' + C.pct(q.ebitdaPct) + '</td>' +
        '<td><span class="badge ' + (q.state === 'actual' ? 'green' : (q.state === 'partial' ? 'amber' : 'violet')) + '">' + q.state + '</span></td></tr>';
    });
    rows += '<tr class="total"><td class="row-label">FY2026</td><td class="num">' + C.money(fc.revenue) + '</td>' +
      '<td class="num">' + C.signedPct(pl.revenue ? (fc.revenue - pl.revenue) / pl.revenue : 0) + '</td>' +
      '<td class="num">' + C.pct(fc.gmPct) + '</td><td class="num">' + C.money(fc.ebitda) + '</td>' +
      '<td class="num">' + C.pct(fc.ebitdaPct) + '</td><td><span class="badge cyan">Outlook</span></td></tr></tbody>';
    A.html('quarterGrid', rows);

    A.insightList('insightList', C.insights(e, s));

    X.line('marginChart', {
      labels: D.months, legend: true,
      datasets: [
        { label: 'Gross margin %', data: k.series.gm, color: t.green, width: 2.2, pointRadius: 2 },
        { label: 'Opex ratio %', data: k.series.opex.map(function (o, i) { return v.forecast.months[i].revenueTotal ? o / v.forecast.months[i].revenueTotal * 100 : 0; }), color: t.amber, width: 2.2, pointRadius: 2 },
        { label: 'GM policy floor', data: D.months.map(function () { return D.policy.grossMarginFloor * 100; }), color: t.red, width: 1.2, dash: [4, 4] }
      ],
      yTick: function (val) { return val.toFixed(0) + '%'; },
      tooltipCallbacks: { label: function (c) { return ' ' + c.dataset.label + ': ' + c.parsed.y.toFixed(1) + '%'; } }
    });

    var al = C.alerts(e, s);
    var tone = { high: 'red', medium: 'amber', low: 'cyan' };
    A.html('alertList', al.length ? al.slice(0, 4).map(function (a) {
      return '<div class="insight ' + (tone[a.severity] || 'cyan') + '"><div class="insight-ico">' + A.icon(a.icon) + '</div>' +
        '<div style="flex:1"><div class="insight-title">' + A.safe(a.title) + '</div>' +
        '<div class="insight-text">' + A.safe(a.text) + '</div>' +
        '<div class="insight-meta"><span class="badge ' + tone[a.severity] + '">' + a.severity + '</span>' +
        '<a class="badge cyan" href="' + a.href + '">Open ' + A.icon('arrow-right') + '</a></div></div></div>';
    }).join('') : '<div class="empty-state">' + A.icon('shield-check') + '<div>No open items outside policy tolerance.</div></div>');
    A.refreshIcons();
    A.html('discText', D.disclaimer);
  }

  function openMonth(m) {
    var e = A.state.entityId, s = A.scenario();
    var v = C.views(e, s);
    var a = v.actual.months[m], p = v.plan.months[m];
    var state = m <= D.closedThrough ? 'Closed actual' : (m === D.currentMonth ? 'In-flight' : 'Forecast');
    var body = '<div class="section-label">' + D.monthsLong[m] + ' 2026 · ' + state + '</div><div class="kv">' +
      '<span class="k">Revenue</span><span class="v">' + C.moneyFull(a.revenueTotal) + '</span>' +
      '<span class="k">Plan</span><span class="v">' + C.moneyFull(p.revenueTotal) + '</span>' +
      '<span class="k">Variance</span><span class="v">' + C.signedMoney(a.revenueTotal - p.revenueTotal) + '</span>' +
      '<span class="k">Gross margin</span><span class="v">' + C.pct(a.gmPct) + '</span>' +
      '<span class="k">Operating expenses</span><span class="v">' + C.moneyFull(a.opexTotal) + '</span>' +
      '<span class="k">EBITDA</span><span class="v">' + C.moneyFull(a.ebitda) + '</span>' +
      '<span class="k">Headcount</span><span class="v">' + C.num(a.headcount) + '</span></div>' +
      '<div class="section-label">Revenue by stream</div><div class="kv">' +
      D.segments.map(function (sg) {
        return '<span class="k">' + A.safe(sg.name) + '</span><span class="v">' + C.money(a.revenue[sg.id]) +
          ' <span class="muted">(' + C.signedPct(p.revenue[sg.id] ? (a.revenue[sg.id] - p.revenue[sg.id]) / p.revenue[sg.id] : 0) + ')</span></span>';
      }).join('') + '</div>' +
      '<div class="section-label">Operating expense by department</div><div class="kv">' +
      D.departments.map(function (d) {
        return '<span class="k">' + A.safe(d.name) + '</span><span class="v">' + C.money(a.opex[d.id]) +
          ' <span class="muted">(' + C.signedPct(p.opex[d.id] ? (a.opex[d.id] - p.opex[d.id]) / p.opex[d.id] : 0) + ')</span></span>';
      }).join('') + '</div>';
    A.drawer({ title: D.monthsLong[m] + ' 2026', sub: C.entity(e).name + ' · ' + s.name, body: body,
      footer: '<button class="btn primary" id="closeM">Close</button>' });
    A.on(A.byId('closeM'), 'click', A.closeOverlay);
  }

  A.boot({ active: 'overview', crumb: 'Planning Overview', render: render });
  A.scopePicker('scopePicker', A.scope());

  A.on(A.byId('exportBtn'), 'click', function () {
    var v = C.views(A.state.entityId, A.scenario());
    var rows = v.actual.months.map(function (m, i) {
      return [D.monthsLong[i] + ' 2026', m.state, Math.round(m.revenueTotal), Math.round(v.plan.months[i].revenueTotal),
        Math.round(v.forecast.months[i].revenueTotal), Math.round(m.gross), Math.round(m.opexTotal), Math.round(m.ebitda), m.headcount];
    });
    A.csv('fpa-planning-overview.csv',
      ['Period', 'State', 'Actual revenue', 'Plan revenue', 'Latest estimate', 'Gross profit', 'Operating expenses', 'EBITDA', 'Headcount'], rows);
  });
  A.on(A.byId('printBtn'), 'click', A.print);
  A.on(A.byId('reportBtn'), 'click', A.report);
  A.on(A.byId('alertsBtn'), 'click', A.openAlerts);
  A.on(A.byId('qCsvBtn'), 'click', function () {
    var fc = C.kpis(A.state.entityId, A.scenario()).views.forecast.totals;
    A.csv('fpa-planning-quarters.csv', ['Quarter', 'Revenue', 'Gross margin %', 'EBITDA', 'EBITDA %', 'Net income', 'State'],
      fc.quarters.map(function (q) {
        return [q.label, Math.round(q.revenue), (q.gmPct * 100).toFixed(1), Math.round(q.ebitda), (q.ebitdaPct * 100).toFixed(1), Math.round(q.net), q.state];
      }));
  });
})();


