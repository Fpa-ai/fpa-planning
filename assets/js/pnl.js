/* FPA AI — FP&A Planning Studio · P&L Explorer page */
(function () {
  'use strict';
  var D = window.FPD, C = window.FPC, A = window.FPApp, X = window.FPCharts;
  var primary = 'actual';

  function models() {
    return {
      actual: C.build({ version: 'actual', entityId: A.state.entityId, scenario: A.scenario() }),
      plan: C.build({ version: 'plan', entityId: A.state.entityId, scenario: A.scenario() }),
      forecast: C.build({ version: 'forecast', entityId: A.state.entityId, scenario: A.scenario() }),
      prior: C.build({ version: 'prior', entityId: A.state.entityId, scenario: A.scenario() })
    };
  }

  function range() { return C.scopeRange(A.scope()); }

  function summarize(model, r) {
    var months = model.months.slice(r[0], r[1] + 1);
    var sum = function (f) { return months.reduce(function (a, x) { return a + f(x); }, 0); };
    var s = {
      revenue: sum(function (x) { return x.revenueTotal; }),
      cogs: sum(function (x) { return x.cogsTotal; }),
      gross: sum(function (x) { return x.gross; }),
      opex: sum(function (x) { return x.opexTotal; }),
      ebitda: sum(function (x) { return x.ebitda; }),
      da: sum(function (x) { return x.da; }),
      ebit: sum(function (x) { return x.ebit; }),
      interest: sum(function (x) { return x.interest; }),
      pbt: sum(function (x) { return x.pbt; }),
      tax: sum(function (x) { return x.tax; }),
      net: sum(function (x) { return x.net; }),
      bySeg: {}, byDept: {}, byCogs: { labour: 0, subcon: 0, hosting: 0 }
    };
    D.segments.forEach(function (sg) { s.bySeg[sg.id] = sum(function (x) { return x.revenue[sg.id]; }); });
    D.departments.forEach(function (dd) { s.byDept[dd.id] = sum(function (x) { return x.opex[dd.id]; }); });
    D.cogsLines.forEach(function (cl) { s.byCogs[cl.id] = sum(function (x) { return x.cogsLines[cl.id]; }); });
    s.gmPct = s.revenue ? s.gross / s.revenue : 0;
    s.opexPct = s.revenue ? s.opex / s.revenue : 0;
    s.ebitdaPct = s.revenue ? s.ebitda / s.revenue : 0;
    s.ebitPct = s.revenue ? s.ebit / s.revenue : 0;
    s.netPct = s.revenue ? s.net / s.revenue : 0;
    return s;
  }

  function modelLabel(id) { return id === 'actual' ? 'Actual' : id === 'plan' ? 'Plan' : 'Forecast'; }

  function renderModePicker() {
    var el = A.byId('periodMode');
    el.className = 'segmented';
    el.innerHTML = ['actual', 'plan', 'forecast'].map(function (id) {
      return '<button data-mode="' + id + '" class="' + (id === primary ? 'selected' : '') + '">' + modelLabel(id) + '</button>';
    }).join('');
    A.qa('button', el).forEach(function (b) {
      A.on(b, 'click', function () { primary = b.getAttribute('data-mode'); renderModePicker(); render(); });
    });
  }

  function renderKpis() {
    var r = range(), m = models();
    var p = summarize(m[primary], r), a = summarize(m.actual, r), plan = summarize(m.plan, r), py = summarize(m.prior, r);
    A.kpiGrid('kpiGrid', [
      A.kpiCard({ icon: 'coins', label: modelLabel(primary) + ' revenue', value: C.money(p.revenue),
        meta: '<span>vs plan ' + C.signedPct(plan.revenue ? (p.revenue - plan.revenue) / plan.revenue : 0) + '</span>' + A.delta(py.revenue ? (p.revenue - py.revenue) / py.revenue : 0),
        accent: 'var(--cyan)', dim: 'var(--cyan-dim)' }),
      A.kpiCard({ icon: 'percent', label: 'Gross margin', value: C.pct(p.gmPct),
        meta: '<span>plan ' + C.pct(plan.gmPct) + '</span><span class="badge ' + (p.gmPct >= D.policy.grossMarginFloor ? 'green' : 'red') + '">Floor ' + C.pct(D.policy.grossMarginFloor) + '</span>',
        accent: 'var(--green)', dim: 'var(--green-dim)' }),
      A.kpiCard({ icon: 'activity', label: 'EBITDA', value: C.money(p.ebitda), unit: C.pct(p.ebitdaPct),
        meta: '<span>plan ' + C.money(plan.ebitda) + '</span>' + A.delta(p.ebitda - plan.ebitda, C.signedPct(plan.ebitda ? (p.ebitda - plan.ebitda) / plan.ebitda : 0)),
        accent: 'var(--teal)', dim: 'rgba(45,212,191,.14)' }),
      A.kpiCard({ icon: 'wallet', label: 'Net income', value: C.money(p.net), unit: C.pct(p.netPct),
        meta: '<span>plan ' + C.money(plan.net) + '</span>' + A.delta(p.net - plan.net, C.signedMoney(p.net - plan.net)),
        accent: 'var(--violet)', dim: 'var(--violet-dim)' }),
      A.kpiCard({ icon: 'trending-up', label: 'Operating expense ratio', value: C.pct(p.opexPct),
        meta: '<span>ceiling ' + C.pct(D.policy.opexRatioCeiling) + '</span><span class="badge ' + (p.opexPct > D.policy.opexRatioCeiling ? 'red' : 'green') + '">' + (p.opexPct > D.policy.opexRatioCeiling ? 'Above' : 'Within') + '</span>',
        accent: 'var(--amber)', dim: 'var(--amber-dim)' })
    ]);
  }

  function statementRow(label, a, p, f, opts) {
    opts = opts || {};
    var diff = a - p;
    var fav = opts.cost ? -diff : diff;
    var cls = opts.cls || '';
    return '<tr class="' + cls + '"><td class="cell-main' + (opts.indent ? ' indent' : '') + '">' + A.safe(label) + '</td>' +
      '<td class="r">' + C.moneyFull(a) + '</td><td class="r">' + C.moneyFull(p) + '</td><td class="r">' + C.moneyFull(f) + '</td>' +
      '<td class="r ' + (fav >= 0 ? 'pos' : 'neg') + '">' + C.signedMoney(diff) + '</td></tr>';
  }

  function renderStatement() {
    var r = range(), m = models();
    var a = summarize(m.actual, r), p = summarize(m.plan, r), f = summarize(m.forecast, r);
    A.html('pnlLabel', C.scopeLabel(A.scope()));
    var h = '<thead><tr><th>Line item</th><th class="r">Actual</th><th class="r">Plan</th><th class="r">Forecast</th><th class="r">Actual vs plan</th></tr></thead><tbody>';

    D.plStructure.forEach(function (row) {
      if (row.type === 'group') {
        h += '<tr class="group"><td class="cell-main">' + A.safe(row.label) + '</td><td></td><td></td><td></td><td></td></tr>';
        return;
      }
      if (row.type === 'segments') {
        D.segments.forEach(function (sg) {
          h += statementRow(sg.name, a.bySeg[sg.id], p.bySeg[sg.id], f.bySeg[sg.id], { indent: true });
        });
        return;
      }
      if (row.type === 'cogs') {
        D.cogsLines.forEach(function (cl) {
          h += statementRow(cl.name, a.byCogs[cl.id], p.byCogs[cl.id], f.byCogs[cl.id], { indent: true, cost: true });
        });
        return;
      }
      if (row.type === 'opex') {
        D.departments.forEach(function (dd) {
          h += statementRow(dd.name, a.byDept[dd.id], p.byDept[dd.id], f.byDept[dd.id], { indent: true, cost: true });
        });
        return;
      }
      if (row.type === 'ratio') {
        h += '<tr class="subtotal"><td class="cell-main">' + A.safe(row.label) + '</td>' +
          '<td class="r">' + C.pct(a[row.id]) + '</td><td class="r">' + C.pct(p[row.id]) + '</td><td class="r">' + C.pct(f[row.id]) + '</td>' +
          '<td class="r">' + C.signedPct(a[row.id] - p[row.id]) + '</td></tr>';
        return;
      }
      var cls = row.type === 'total' ? 'total' : (row.type === 'subtotal' ? 'subtotal' : '');
      h += statementRow(row.label, a[row.id], p[row.id], f[row.id], { cls: cls, cost: row.id === 'cogs' || row.id === 'opex' || row.id === 'tax' || row.id === 'da' || row.id === 'interest' });
    });
    h += '</tbody>';
    A.html('pnlTable', h);
    A.html('pnlFoot', '<span>Period ' + C.scopeLabel(A.scope()) + '</span><span>·</span>' +
      '<span>Net margin ' + C.pct(a.netPct) + '</span><span>·</span>' +
      '<span>Gross margin ' + C.pct(a.gmPct) + '</span><span>·</span>' +
      '<span>Figures in USD</span>');
  }

  function renderOpex() {
    var m = models(), r = range(), p = summarize(m[primary], r), th = X.theme();
    X.doughnut('opexChart', {
      labels: D.departments.map(function (d) { return d.short; }),
      data: D.departments.map(function (d) { return p.byDept[d.id]; }),
      colors: [th.cyan, th.violet, th.green, th.amber, th.blue, th.teal],
      tooltipCallbacks: { label: function (c) {
        var total = D.departments.reduce(function (acc, d) { return acc + p.byDept[d.id]; }, 0);
        return ' ' + c.label + ': ' + C.money(c.parsed) + ' (' + (total ? (c.parsed / total * 100).toFixed(1) : 0) + '%)';
      } }
    });
    var top = D.departments.slice().sort(function (x, y) { return p.byDept[y.id] - p.byDept[x.id]; })[0];
    A.html('opexFoot', '<span>' + modelLabel(primary) + ' opex <b class="num">' + C.money(p.opex) + '</b></span><span>·</span>' +
      '<span>Largest: <b>' + A.safe(top.name) + '</b> ' + C.pct(p.byDept[top.id] / (p.opex || 1)) + '</span>');
  }

  function renderQuarter() {
    var m = models(), th = X.theme(), model = m[primary];
    X.bar('quarterChart', {
      labels: model.totals.quarters.map(function (q) { return q.label; }),
      datasets: [
        { label: 'Gross profit', data: model.totals.quarters.map(function (q) { return q.gross; }), color: th.cyan },
        { label: 'EBITDA', data: model.totals.quarters.map(function (q) { return q.ebitda; }), color: th.teal },
        { label: 'Net income', data: model.totals.quarters.map(function (q) { return q.net; }), color: th.violet }
      ],
      yTick: function (v) { return C.money(v); },
      tooltipCallbacks: { label: function (c) { return ' ' + c.dataset.label + ': ' + C.money(c.parsed.y); } }
    });
    A.html('quarterFoot', '<span>' + modelLabel(primary) + ' FY2026 by quarter</span><span>·</span><span>Net margin ' + C.pct(model.totals.netPct) + '</span>');
  }

  function renderSegments() {
    var m = models(), r = range(), a = summarize(m.actual, r), p = summarize(m.plan, r), f = summarize(m.forecast, r);
    var h = '<thead><tr><th>Stream</th><th class="r">Actual</th><th class="r">Plan</th><th class="r">Forecast</th><th class="r">Actual vs plan</th><th class="r">Mix</th></tr></thead><tbody>';
    D.segments.forEach(function (sg) {
      var d = a.bySeg[sg.id] - p.bySeg[sg.id];
      h += '<tr><td class="cell-main">' + A.safe(sg.name) + '<div class="cell-sub">' + A.safe(sg.model) + '</div></td>' +
        '<td class="r">' + C.money(a.bySeg[sg.id]) + '</td><td class="r">' + C.money(p.bySeg[sg.id]) + '</td>' +
        '<td class="r">' + C.money(f.bySeg[sg.id]) + '</td><td class="r ' + (d >= 0 ? 'pos' : 'neg') + '">' + C.signedMoney(d) + '</td>' +
        '<td class="r">' + C.pct(a.revenue ? a.bySeg[sg.id] / a.revenue : 0) + '</td></tr>';
    });
    h += '<tr class="total"><td class="cell-main">Total revenue</td><td class="r">' + C.money(a.revenue) + '</td>' +
      '<td class="r">' + C.money(p.revenue) + '</td><td class="r">' + C.money(f.revenue) + '</td>' +
      '<td class="r ' + (a.revenue - p.revenue >= 0 ? 'pos' : 'neg') + '">' + C.signedMoney(a.revenue - p.revenue) + '</td>' +
      '<td class="r">100%</td></tr></tbody>';
    A.html('segmentTable', h);
  }

  function renderNotes() {
    A.insightList('statementNotes', C.insights(A.state.entityId, A.scenario()).slice(0, 4));
  }

  function render() {
    renderKpis();
    renderStatement();
    renderOpex();
    renderQuarter();
    renderSegments();
    renderNotes();
    A.html('discText', D.disclaimer);
    A.refreshIcons();
  }

  A.boot({ active: 'pnl', crumb: 'P&L Explorer', render: render });
  A.scopePicker('scopePicker', A.scope());
  renderModePicker();

  A.on(A.byId('exportBtn'), 'click', function () {
    var r = range(), m = models();
    var a = summarize(m.actual, r), p = summarize(m.plan, r), f = summarize(m.forecast, r);
    var rows = [
      ['Revenue', a.revenue, p.revenue, f.revenue], ['Cost of services', a.cogs, p.cogs, f.cogs],
      ['Gross profit', a.gross, p.gross, f.gross], ['Operating expenses', a.opex, p.opex, f.opex],
      ['EBITDA', a.ebitda, p.ebitda, f.ebitda], ['Depreciation & amortisation', a.da, p.da, f.da],
      ['EBIT', a.ebit, p.ebit, f.ebit], ['Net interest', a.interest, p.interest, f.interest],
      ['Profit before tax', a.pbt, p.pbt, f.pbt], ['Tax', a.tax, p.tax, f.tax], ['Net income', a.net, p.net, f.net]
    ];
    A.csv('fpa-pnl.csv', ['Line', 'Actual', 'Plan', 'Forecast'],
      rows.map(function (x) { return [x[0], Math.round(x[1]), Math.round(x[2]), Math.round(x[3])]; }));
  });
  A.on(A.byId('printBtn'), 'click', A.print);
  A.on(A.byId('reportBtn'), 'click', A.report);
})();
