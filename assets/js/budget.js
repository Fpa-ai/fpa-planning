/* FPA AI — FP&A Planning Studio · Budget Builder page */
(function () {
  'use strict';
  var D = window.FPD, C = window.FPC, A = window.FPApp, X = window.FPCharts;
  var gridView = 'month';

  function model() { return C.build({ version: 'plan', entityId: A.state.entityId, scenario: A.scenario() }); }
  function latest() { return C.build({ version: 'forecast', entityId: A.state.entityId, scenario: A.scenario() }); }

  function sliceSum(months, f) { return months.reduce(function (a, x) { return a + f(x); }, 0); }

  function renderKpis() {
    var pl = model(), fc = latest(), t = pl.totals, ft = fc.totals;
    A.kpiGrid('kpiGrid', [
      A.kpiCard({ icon: 'target', label: 'Plan revenue', value: C.money(t.revenue),
        meta: '<span>Latest est. ' + C.money(ft.revenue) + '</span>' + A.delta(ft.revenue - t.revenue, C.signedPct(t.revenue ? (ft.revenue - t.revenue) / t.revenue : 0)),
        accent: 'var(--cyan)', dim: 'var(--cyan-dim)', sparkId: 'bpRev' }),
      A.kpiCard({ icon: 'percent', label: 'Plan gross margin', value: C.pct(t.gmPct),
        meta: '<span>floor ' + C.pct(D.policy.grossMarginFloor) + '</span><span class="badge ' + (t.gmPct >= D.policy.grossMarginFloor ? 'green' : 'red') + '">' + (t.gmPct >= D.policy.grossMarginFloor ? 'Within' : 'Below') + '</span>',
        accent: 'var(--green)', dim: 'var(--green-dim)', sparkId: 'bpGm' }),
      A.kpiCard({ icon: 'wallet', label: 'Plan operating expenses', value: C.money(t.opex), unit: C.pct(t.opexPct),
        meta: '<span>ceiling ' + C.pct(D.policy.opexRatioCeiling) + '</span><span class="badge ' + (t.opexPct > D.policy.opexRatioCeiling ? 'red' : 'green') + '">' + (t.opexPct > D.policy.opexRatioCeiling ? 'Above' : 'Within') + '</span>',
        accent: 'var(--amber)', dim: 'var(--amber-dim)', sparkId: 'bpOp' }),
      A.kpiCard({ icon: 'activity', label: 'Plan EBITDA', value: C.money(t.ebitda), unit: C.pct(t.ebitdaPct),
        meta: '<span>floor ' + C.pct(D.policy.ebitdaMarginFloor) + '</span><span>net ' + C.money(t.net) + '</span>',
        accent: 'var(--teal)', dim: 'rgba(45,212,191,.14)', sparkId: 'bpEb' }),
      A.kpiCard({ icon: 'users', label: 'Plan headcount', value: C.num(t.headcount),
        meta: '<span>cap ' + C.num(D.policy.headcountCap) + '</span><span>rev/FTE ' + C.money(t.revPerFte) + '</span>',
        accent: 'var(--violet)', dim: 'var(--violet-dim)', sparkId: 'bpHc' })
    ]);
    var th = X.theme();
    X.spark('bpRev', pl.months.map(function (x) { return x.revenueTotal; }), th.cyan, { labels: D.months });
    X.spark('bpGm', pl.months.map(function (x) { return x.gmPct * 100; }), th.green);
    X.spark('bpOp', pl.months.map(function (x) { return x.opexTotal; }), th.amber);
    X.spark('bpEb', pl.months.map(function (x) { return x.ebitda; }), th.teal);
    X.spark('bpHc', pl.months.map(function (x) { return x.headcount; }), th.violet);
  }

  function renderDrivers() {
    var html = D.segments.map(function (s) {
      var d = s.drivers, annual = C.annual[s.id], share = C.annual.revenue ? annual / C.annual.revenue : 0;
      var chips = '';
      if (s.id === 'adv') chips = [['Billable FTE', C.num(d.billableFte)], ['Utilisation', C.pct(d.utilisation)], ['Rate / hr', C.moneyFull(d.ratePerHour)], ['Hours / mo', C.num(d.hoursPerMonth)]];
      else if (s.id === 'mfd') chips = [['Contracts', C.num(d.contracts)], ['ARPU', C.moneyFull(d.arpu)], ['Churn', C.pct(d.monthlyChurn)], ['Net retention', C.pct(Math.max(0, d.netRetention - 1)) + ' above']];
      else chips = [['Seats', C.num(d.seats)], ['Price / seat', C.moneyFull(d.pricePerSeat)], ['Churn', C.pct(d.monthlyChurn)], ['Net retention', C.pct(Math.max(0, d.netRetention - 1)) + ' above']];
      return '<div class="insight cyan" style="margin:0">' +
        '<div class="insight-ico" style="background:' + s.hex + '22;color:' + s.hex + '">' + A.icon('trending-up') + '</div>' +
        '<div style="flex:1"><div class="insight-title">' + A.safe(s.name) + '</div>' +
        '<div class="insight-text">' + A.safe(s.model) + '</div>' +
        '<div class="insight-meta">' + chips.map(function (c) {
          return '<span class="badge neutral">' + A.safe(c[0]) + ' <b class="num">' + A.safe(c[1]) + '</b></span>';
        }).join('') + '</div>' +
        '<div class="meter-row" style="margin-top:9px"><div class="meter"><span style="width:' + (share * 100).toFixed(1) + '%"></span></div>' +
        '<span class="meter-val">' + C.pct(share) + '</span></div>' +
        '<div class="insight-meta"><span class="badge green">Annual ' + C.money(annual) + '</span>' +
        '<span class="badge neutral">COGS ' + C.pct(s.cogsPct) + '</span></div>' +
        '</div></div>';
    }).join('');
    A.html('driverGrid', html);
    A.html('driverTotal', 'Total ' + C.money(C.annual.revenue));
    A.refreshIcons();
  }

  function gridColumns() {
    if (gridView === 'quarter') {
      return [
        { label: 'Q1 FY26', months: [0, 1, 2] }, { label: 'Q2 FY26', months: [3, 4, 5] },
        { label: 'Q3 FY26', months: [6, 7, 8] }, { label: 'Q4 FY26', months: [9, 10, 11] },
        { label: 'FY2026', months: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }
      ];
    }
    return D.months.map(function (m, i) { return { label: m, months: [i] }; })
      .concat([{ label: 'FY26', months: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }]);
  }

  function renderGrid() {
    var pl = model();
    var cols = gridColumns();
    var sum = function (months, f) { return sliceSum(months.map(function (i) { return pl.months[i]; }), f); };

    var h = '<thead><tr><th class="row-label">Line item</th>' + cols.map(function (c) {
      return '<th class="num' + (c.label === 'FY2026' || c.label === 'FY26' ? ' q-head' : '') + '">' + c.label + '</th>';
    }).join('') + '</tr></thead><tbody>';

    function row(label, f, opts) {
      opts = opts || {};
      return '<tr class="' + (opts.cls || '') + '"><td class="row-label' + (opts.indent ? ' indent' : '') + '">' + A.safe(label) + '</td>' +
        cols.map(function (c) {
          return '<td class="num ' + (opts.heat ? opts.heat(sum(c.months, f)) : '') + '">' + (opts.fmt || C.money)(sum(c.months, f)) + '</td>';
        }).join('') + '</tr>';
    }

    h += '<tr class="group"><td class="row-label">Revenue</td>' + cols.map(function () { return '<td></td>'; }).join('') + '</tr>';
    D.segments.forEach(function (s) {
      h += row(s.name, function (x) { return x.revenue[s.id]; }, { indent: true });
    });
    h += row('Total revenue', function (x) { return x.revenueTotal; }, { cls: 'total' });

    h += '<tr class="group"><td class="row-label">Cost of services</td>' + cols.map(function () { return '<td></td>'; }).join('') + '</tr>';
    D.cogsLines.forEach(function (cl) {
      h += row(cl.name, function (x) { return x.cogsLines[cl.id]; }, { indent: true });
    });
    h += row('Total cost of services', function (x) { return x.cogsTotal; }, { cls: 'total' });
    h += row('Gross profit', function (x) { return x.gross; }, { cls: 'subtotal' });

    var ratioRow = function (label, f) {
      return '<tr><td class="row-label">' + label + '</td>' + cols.map(function (c) {
        var rev = sum(c.months, function (x) { return x.revenueTotal; });
        return '<td class="num">' + (rev ? C.pct(sum(c.months, f) / rev) : '—') + '</td>';
      }).join('') + '</tr>';
    };
    h += ratioRow('Gross margin %', function (x) { return x.gross; });

    h += '<tr class="group"><td class="row-label">Operating expenses</td>' + cols.map(function () { return '<td></td>'; }).join('') + '</tr>';
    D.departments.forEach(function (d) {
      h += row(d.name, function (x) { return x.opex[d.id]; }, { indent: true });
    });
    h += row('Total operating expenses', function (x) { return x.opexTotal; }, { cls: 'total' });
    h += ratioRow('Operating expense ratio', function (x) { return x.opexTotal; });
    h += row('EBITDA', function (x) { return x.ebitda; }, { cls: 'subtotal' });
    h += ratioRow('EBITDA margin %', function (x) { return x.ebitda; });
    h += row('Depreciation & amortisation', function (x) { return x.da; });
    h += row('EBIT', function (x) { return x.ebit; }, { cls: 'subtotal' });
    h += row('Net interest expense', function (x) { return x.interest; });
    h += row('Profit before tax', function (x) { return x.pbt; }, { cls: 'subtotal' });
    h += row('Tax provision', function (x) { return x.tax; });
    h += row('Net income', function (x) { return x.net; }, { cls: 'total' });
    h += '</tbody>';
    A.html('budgetGrid', h);

    A.html('gridFoot', '<span>Closing headcount <b class="num">' + C.num(pl.totals.headcount) + '</b></span><span>·</span>' +
      '<span>Revenue per FTE <b class="num">' + C.money(pl.totals.revPerFte) + '</b></span><span>·</span>' +
      '<span>Gross margin <b class="num">' + C.pct(pl.totals.gmPct) + '</b></span><span>·</span>' +
      '<span>EBITDA <b class="num">' + C.money(pl.totals.ebitda) + '</b> (' + C.pct(pl.totals.ebitdaPct) + ')</span>');
  }

  function renderDepts() {
    var pl = model(), fc = latest();
    var rows = '<thead><tr><th>Department</th><th class="r">Share</th><th class="r">Plan</th><th class="r">Latest est.</th>' +
      '<th class="r">Variance</th><th>Status</th></tr></thead><tbody>';
    D.departments.forEach(function (d) {
      var p = pl.totals.byDept[d.id], f = fc.totals.byDept[d.id], v = f - p, pct = p ? v / p : 0;
      var st = Math.abs(pct) > D.policy.varianceTolerance ? (pct > 0 ? 'red' : 'green') : 'neutral';
      rows += '<tr><td><div class="cell-main">' + A.safe(d.short) + '</div><div class="cell-sub">' + A.safe(d.leader) + ' · ' + C.num(Math.round(d.head * C.weight(A.state.entityId))) + ' FTE</div></td>' +
        '<td class="r">' + C.pct(d.share) + '</td><td class="r">' + C.money(p) + '</td><td class="r">' + C.money(f) + '</td>' +
        '<td class="r ' + (v > 0 ? 'neg' : 'pos') + '">' + C.signedMoney(v) + '<div class="cell-sub">' + C.signedPct(pct) + '</div></td>' +
        '<td><span class="badge ' + st + '">' + (st === 'red' ? 'Over' : st === 'green' ? 'Under' : 'In line') + '</span></td></tr>';
    });
    rows += '<tr class="total"><td class="cell-main">Total operating expenses</td><td class="r"></td>' +
      '<td class="r">' + C.money(pl.totals.opex) + '</td><td class="r">' + C.money(fc.totals.opex) + '</td>' +
      '<td class="r ' + (fc.totals.opex - pl.totals.opex > 0 ? 'neg' : 'pos') + '">' + C.signedMoney(fc.totals.opex - pl.totals.opex) + '</td><td></td></tr>';
    A.html('deptTable', rows);
  }

  function renderPolicy() {
    var pl = model().totals;
    var items = [
      { ok: pl.gmPct >= D.policy.grossMarginFloor, title: 'Gross margin floor', text: 'Plan ' + C.pct(pl.gmPct) + ' vs floor ' + C.pct(D.policy.grossMarginFloor) + '.' },
      { ok: pl.opexPct <= D.policy.opexRatioCeiling, title: 'Operating expense ceiling', text: 'Plan ratio ' + C.pct(pl.opexPct) + ' vs ceiling ' + C.pct(D.policy.opexRatioCeiling) + '.' },
      { ok: pl.ebitdaPct >= D.policy.ebitdaMarginFloor, title: 'EBITDA margin floor', text: 'Plan ' + C.pct(pl.ebitdaPct) + ' vs floor ' + C.pct(D.policy.ebitdaMarginFloor) + '.' },
      { ok: pl.headcount <= D.policy.headcountCap, title: 'Headcount cap', text: 'Closing plan ' + C.num(pl.headcount) + ' vs cap ' + C.num(D.policy.headcountCap) + '.' },
      { ok: true, title: 'Variance tolerance', text: 'Lines beyond ±' + C.pct(D.policy.varianceTolerance, 1) + ' are reviewed at the monthly performance meeting.' },
      { ok: true, title: 'Budget lock', text: 'Locked ' + D.policy.budgetLockDate + '. A full reforecast triggers on a revenue miss greater than ' + C.pct(D.policy.reforecastTrigger) + '.' }
    ];
    A.html('policyList', items.map(function (i) {
      return '<div class="insight ' + (i.ok ? 'green' : 'amber') + '"><div class="insight-ico">' + A.icon(i.ok ? 'check-circle-2' : 'alert-triangle') + '</div>' +
        '<div style="flex:1"><div class="insight-title">' + A.safe(i.title) + '</div><div class="insight-text">' + A.safe(i.text) + '</div></div></div>';
    }).join(''));
    A.refreshIcons();
  }

  function render() {
    renderKpis();
    renderDrivers();
    renderGrid();
    renderDepts();
    renderPolicy();
    A.html('discText', D.disclaimer);
    A.refreshIcons();
  }

  A.boot({ active: 'budget', crumb: 'Budget Builder', render: render });

  A.qa('#gridView button').forEach(function (b) {
    A.on(b, 'click', function () {
      gridView = b.getAttribute('data-view');
      A.qa('#gridView button').forEach(function (x) { x.classList.remove('selected'); });
      b.classList.add('selected');
      renderGrid();
    });
  });

  A.on(A.byId('exportBtn'), 'click', function () {
    var pl = model();
    A.csv('fpa-budget.csv',
      ['Month', 'State', 'Revenue', 'Cost of services', 'Gross profit', 'Gross margin %', 'Opex', 'EBITDA', 'Net income', 'Headcount'],
      pl.months.map(function (m) {
        return [m.long + ' 2026', m.state, Math.round(m.revenueTotal), Math.round(m.cogsTotal), Math.round(m.gross),
          (m.gmPct * 100).toFixed(1), Math.round(m.opexTotal), Math.round(m.ebitda), Math.round(m.net), m.headcount];
      }));
  });
  A.on(A.byId('gridCsvBtn'), 'click', function () {
    var pl = model();
    var rows = D.segments.map(function (s) {
      return [s.name].concat(pl.months.map(function (m) { return Math.round(m.revenue[s.id]); }));
    });
    A.csv('fpa-budget-grid.csv', ['Stream'].concat(D.months), rows);
  });
  A.on(A.byId('printBtn'), 'click', A.print);
  A.on(A.byId('reportBtn'), 'click', A.report);
})();
