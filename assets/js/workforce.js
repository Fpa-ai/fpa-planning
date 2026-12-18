/* FPA AI — FP&A Planning Studio · Workforce Planning page */
(function () {
  'use strict';
  var D = window.FPD, C = window.FPC, A = window.FPApp, X = window.FPCharts;

  function wf() { return C.workforce(A.state.entityId, A.scenario()); }
  function forecastModel() { return C.build({ version: 'forecast', entityId: A.state.entityId, scenario: A.scenario() }); }

  function renderKpis() {
    var w = wf(), fc = forecastModel(), k = C.kpis(A.state.entityId, A.scenario());
    var over = w.totalHead - w.planHead;
    A.kpiGrid('kpiGrid', [
      A.kpiCard({ icon: 'users', label: 'Closing headcount', value: C.num(w.totalHead),
        meta: '<span>plan ' + C.num(w.planHead) + '</span>' + A.delta(over, C.signedPct(w.planHead ? over / w.planHead : 0)),
        accent: 'var(--cyan)', dim: 'var(--cyan-dim)', sparkId: 'wfh' }),
      A.kpiCard({ icon: 'briefcase', label: 'Delivery headcount', value: C.num(w.deliveryHead),
        meta: '<span>non-delivery ' + C.num(w.opexHead) + '</span><span>of ' + C.num(w.totalHead) + '</span>',
        accent: 'var(--violet)', dim: 'var(--violet-dim)' }),
      A.kpiCard({ icon: 'user-minus', label: 'Annualised attrition', value: C.pct(w.avgAttrition),
        meta: '<span>' + C.num(w.attritionHead) + ' leavers / yr</span>',
        accent: 'var(--amber)', dim: 'var(--amber-dim)', sparkId: 'wfa' }),
      A.kpiCard({ icon: 'banknote', label: 'Total employee cost', value: C.money(w.totalComp),
        meta: '<span>loaded base + bonus + benefits</span>',
        accent: 'var(--green)', dim: 'var(--green-dim)' }),
      A.kpiCard({ icon: 'target', label: 'Revenue per FTE', value: C.money(fc.totals.revPerFte),
        meta: '<span>benchmark median $148K</span><span>FY26 revenue ' + C.money(k.fyRevenue) + '</span>',
        accent: 'var(--teal)', dim: 'rgba(45,212,191,.14)' }),
      A.kpiCard({ icon: 'clipboard-list', label: 'Open requisitions', value: C.num(w.openReqs),
        meta: '<span>annualised cost ' + C.money(w.hiringCost) + '</span>',
        accent: 'var(--blue)', dim: 'rgba(96,165,250,.14)' })
    ]);
    var th = X.theme();
    X.spark('wfh', w.series.headcount, th.cyan, { labels: D.months });
    X.spark('wfa', w.roles.map(function (r) { return r.attrition * 100; }), th.amber);
  }

  function renderChart() {
    var w = wf(), th = X.theme();
    X.line('hcChart', {
      labels: D.months,
      datasets: [
        { label: 'Forecast headcount', data: w.series.headcount, color: th.violet, width: 2.4, fill: true, pointRadius: 2 },
        { label: 'Plan headcount', data: w.series.planHeadcount, color: th.cyan, width: 1.8, dash: [4, 4] },
        { label: 'Approved cap', data: D.months.map(function () { return D.policy.headcountCap * C.weight(A.state.entityId); }), color: th.red, width: 1.2, dash: [2, 4] }
      ],
      yTick: function (v) { return C.num(v); },
      tooltipCallbacks: { label: function (c) { return ' ' + c.dataset.label + ': ' + C.num(c.parsed.y); } }
    });
    var w2 = wf();
    A.html('hcFoot', '<span>Closing ' + C.num(w2.totalHead) + '</span><span>·</span>' +
      '<span>Cap utilisation <b class="num ' + (w2.capUtilisation > 1 ? 'neg' : 'pos') + '">' + C.pct(w2.capUtilisation) + '</b></span><span>·</span>' +
      '<span>Attrition ' + C.pct(w2.avgAttrition) + '</span>');
  }

  function renderRoles() {
    var w = wf();
    var h = '<thead><tr><th>Role</th><th class="r">Band</th><th class="r">Head</th><th class="r">Plan</th>' +
      '<th class="r">Base</th><th class="r">Loaded / head</th><th class="r">Total cost</th><th class="r">Attrition</th></tr></thead><tbody>';
    w.roles.forEach(function (r) {
      h += '<tr><td class="cell-main">' + A.safe(r.name) + '</td><td class="r">' + A.safe(r.band) + '</td>' +
        '<td class="r">' + C.num(r.head) + '</td><td class="r">' + C.num(r.planHead) + '</td>' +
        '<td class="r">' + C.money(r.base) + '</td><td class="r">' + C.money(r.costPerHead) + '</td>' +
        '<td class="r">' + C.money(r.totalCost) + '</td><td class="r">' + C.pct(r.attrition) + '</td></tr>';
    });
    h += '<tr class="total"><td class="cell-main">Total</td><td class="r"></td><td class="r">' + C.num(w.roleHead) + '</td>' +
      '<td class="r">' + C.num(w.planHead) + '</td><td class="r"></td><td class="r"></td>' +
      '<td class="r">' + C.money(w.totalComp) + '</td><td class="r">' + C.pct(w.avgAttrition) + '</td></tr></tbody>';
    A.html('roleTable', h);
  }

  function renderGuard() {
    var w = wf();
    var items = [
      { ok: w.totalHead <= D.policy.headcountCap, title: 'Approved headcount cap', text: C.num(w.totalHead) + ' of ' + C.num(D.policy.headcountCap) + ' used (' + C.pct(w.capUtilisation) + ').' },
      { ok: w.openReqs < 30, title: 'Open requisitions', text: C.num(w.openReqs) + ' open roles with an annualised cost of ' + C.money(w.hiringCost) + '.' },
      { ok: w.avgAttrition < 0.15, title: 'Attrition', text: 'Annualised attrition of ' + C.pct(w.avgAttrition) + ' across ' + C.num(w.roleHead) + ' role-based heads.' },
      { ok: true, title: 'Revenue per FTE', text: C.money(C.build({ version: 'forecast', entityId: A.state.entityId, scenario: A.scenario() }).totals.revPerFte) + ' versus a peer-set median of $148K.' },
      { ok: true, title: 'Hiring cadence', text: 'Requisitions are staged monthly; the downside case pauses low-priority support roles.' }
    ];
    A.html('guardList', items.map(function (i) {
      return '<div class="insight ' + (i.ok ? 'green' : 'amber') + '"><div class="insight-ico">' + A.icon(i.ok ? 'check-circle-2' : 'alert-triangle') + '</div>' +
        '<div style="flex:1"><div class="insight-title">' + A.safe(i.title) + '</div><div class="insight-text">' + A.safe(i.text) + '</div></div></div>';
    }).join(''));
    A.refreshIcons();
  }

  function renderDepts() {
    var w = wf();
    var h = '<thead><tr><th>Department</th><th>Leader</th><th class="r">Head</th><th class="r">Plan head</th>' +
      '<th class="r">Plan cost</th><th class="r">Forecast cost</th><th class="r">Variance</th><th class="r">Share of opex</th></tr></thead><tbody>';
    w.departments.forEach(function (d) {
      h += '<tr><td class="cell-main">' + A.safe(d.name) + '<div class="cell-sub">' + A.safe(d.note) + '</div></td>' +
        '<td>' + A.safe(d.leader) + '</td><td class="r">' + C.num(d.head) + '</td><td class="r">' + C.num(d.planHead) + '</td>' +
        '<td class="r">' + C.money(d.planCost) + '</td><td class="r">' + C.money(d.forecastCost) + '</td>' +
        '<td class="r ' + (d.variance > 0 ? 'neg' : 'pos') + '">' + C.signedMoney(d.variance) + '<div class="cell-sub">' + C.signedPct(d.variancePct) + '</div></td>' +
        '<td class="r">' + C.pct(d.shareOfOpex) + '</td></tr>';
    });
    h += '</tbody>';
    A.html('deptTable', h);
  }

  function renderHiring() {
    var w = wf();
    var h = '<thead><tr><th>Req</th><th>Department</th><th>Role</th><th class="r">Reqs</th><th class="r">Filled</th>' +
      '<th class="r">Open</th><th>Priority</th><th>Status</th><th class="r">Annual cost</th></tr></thead><tbody>';
    w.hiring.forEach(function (h2) {
      var tone = h2.priority === 'Critical' ? 'red' : (h2.priority === 'High' ? 'amber' : 'neutral');
      var st = h2.status === 'Complete' ? 'green' : (h2.status === 'Cancelled' ? 'red' : (h2.status === 'On hold' ? 'amber' : 'cyan'));
      h += '<tr><td class="cell-main">' + A.safe(h2.id) + '</td><td>' + A.safe(h2.deptName) + '</td>' +
        '<td>' + A.safe(h2.roleName) + '<div class="cell-sub">' + A.safe(h2.note) + '</div></td>' +
        '<td class="r">' + C.num(h2.reqs) + '</td><td class="r">' + C.num(h2.filled) + '</td><td class="r">' + C.num(h2.open) + '</td>' +
        '<td><span class="badge ' + tone + '">' + A.safe(h2.priority) + '</span></td>' +
        '<td><span class="badge ' + st + '">' + A.safe(h2.status) + '</span></td>' +
        '<td class="r">' + C.money(h2.annualCost) + '</td></tr>';
    });
    h += '</tbody>';
    A.html('hireTable', h);
    A.html('reqBadge', w.openReqs + ' open');
    A.html('hireFoot', '<span>' + w.hiring.length + ' requisitions</span><span>·</span>' +
      '<span>Open roles <b class="num">' + C.num(w.openReqs) + '</b></span><span>·</span>' +
      '<span>Annualised hiring cost <b class="num">' + C.money(w.hiringCost) + '</b></span>');
  }

  function render() {
    renderKpis();
    renderChart();
    renderRoles();
    renderGuard();
    renderDepts();
    renderHiring();
    A.html('discText', D.disclaimer);
    A.refreshIcons();
  }

  A.boot({ active: 'workforce', crumb: 'Workforce Planning', render: render });
  A.scopePicker('scopePicker', A.scope());

  A.on(A.byId('exportBtn'), 'click', function () {
    var w = wf();
    A.csv('fpa-workforce-departments.csv',
      ['Department', 'Leader', 'Headcount', 'Plan headcount', 'Plan cost', 'Forecast cost', 'Variance', 'Share of opex'],
      w.departments.map(function (d) {
        return [d.name, d.leader, d.head, d.planHead, Math.round(d.planCost), Math.round(d.forecastCost),
          Math.round(d.variance), (d.shareOfOpex * 100).toFixed(1)];
      }));
  });
  A.on(A.byId('roleCsvBtn'), 'click', function () {
    var w = wf();
    A.csv('fpa-workforce-roles.csv', ['Role', 'Band', 'Headcount', 'Plan headcount', 'Base', 'Loaded cost', 'Total cost', 'Attrition'],
      w.roles.map(function (r) {
        return [r.name, r.band, r.head, r.planHead, Math.round(r.base), Math.round(r.costPerHead),
          Math.round(r.totalCost), (r.attrition * 100).toFixed(1)];
      }));
  });
  A.on(A.byId('printBtn'), 'click', A.print);
  A.on(A.byId('reportBtn'), 'click', A.report);
})();
