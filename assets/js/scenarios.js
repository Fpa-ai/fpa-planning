/* FPA AI — FP&A Planning Studio · Scenario Lab page */
(function () {
  'use strict';
  var D = window.FPD, C = window.FPC, A = window.FPApp, X = window.FPCharts;

  var FIELDS = [
    { key: 'revGrowth', label: 'Revenue growth', hint: 'Applied to open months', min: -0.15, max: 0.10, step: 0.005, kind: 'pct' },
    { key: 'priceDelta', label: 'Price / rate change', hint: 'Rate card and seat pricing', min: -0.05, max: 0.05, step: 0.0025, kind: 'pct' },
    { key: 'cogsInflation', label: 'Cost inflation', hint: 'Delivery labour and hosting', min: 0, max: 0.05, step: 0.0025, kind: 'pct' },
    { key: 'headcountDelta', label: 'Headcount change', hint: 'Net additions to the plan', min: -80, max: 40, step: 2, kind: 'num' },
    { key: 'fxImpact', label: 'FX translation', hint: 'Non-USD revenue translation', min: -0.03, max: 0.02, step: 0.0025, kind: 'pct' }
  ];
  var BASE_CUSTOM = { revGrowth: 0, priceDelta: 0, cogsInflation: 0, headcountDelta: 0, fxImpact: 0 };
  if (!A.state.customCase) A.state.customCase = Object.assign({}, BASE_CUSTOM);

  function isCustom() {
    return FIELDS.some(function (f) { return Math.abs(A.state.customCase[f.key] - BASE_CUSTOM[f.key]) > 1e-9; });
  }
  function baseCompare() { return C.scenarioCompare(A.state.entityId); }
  function customRow() {
    var c = Object.assign({}, A.state.customCase, { note: 'Custom case' });
    return C.scenarioCompare(A.state.entityId, c).rows[0];
  }
  function allRows() {
    var rows = baseCompare().rows.slice();
    if (isCustom()) {
      var cr = customRow(), base = rows[0];
      cr.name = 'Custom case';
      cr.revDelta = cr.revenue - base.revenue;
      cr.ebitdaDelta = cr.ebitda - base.ebitda;
      cr.netDelta = cr.net - base.net;
      cr.headDelta = cr.headcount - base.headcount;
      rows.push(cr);
    }
    return rows;
  }

  function toneFor(row) { return row.belowFloor ? 'red' : (row.id === 'upside' ? 'green' : (row.id === 'downside' ? 'amber' : (row.id === 'stress' ? 'red' : 'cyan'))); }

  function renderKpis() {
    var rows = allRows(), base = rows[0];
    var below = rows.filter(function (r) { return r.belowFloor; }).length;
    A.kpiGrid('kpiGrid', [
      A.kpiCard({ icon: 'target', label: 'Base case revenue', value: C.money(base.revenue),
        meta: '<span>board plan</span><span class="badge cyan">Attainment anchor</span>',
        accent: 'var(--cyan)', dim: 'var(--cyan-dim)' }),
      A.kpiCard({ icon: 'trending-up', label: 'Upside revenue delta', value: C.signedMoney(rows[1].revDelta),
        meta: '<span>EBITDA ' + C.signedMoney(rows[1].ebitdaDelta) + '</span>',
        accent: 'var(--green)', dim: 'var(--green-dim)' }),
      A.kpiCard({ icon: 'trending-down', label: 'Downside revenue delta', value: C.signedMoney(rows[2].revDelta),
        meta: '<span>EBITDA ' + C.signedMoney(rows[2].ebitdaDelta) + '</span>',
        accent: 'var(--amber)', dim: 'var(--amber-dim)' }),
      A.kpiCard({ icon: 'shield-alert', label: 'Severe stress EBITDA', value: C.money(rows[3].ebitda), unit: C.pct(rows[3].ebitdaPct),
        meta: '<span>floor ' + C.pct(D.policy.ebitdaMarginFloor) + '</span><span class="badge ' + (rows[3].belowFloor ? 'red' : 'green') + '">' + (rows[3].belowFloor ? 'Below floor' : 'Within') + '</span>',
        accent: 'var(--red)', dim: 'var(--red-dim)' }),
      A.kpiCard({ icon: 'layers', label: 'Cases below policy floor', value: String(below),
        meta: '<span>of ' + rows.length + ' cases tested</span><span>GM floor ' + C.pct(D.policy.grossMarginFloor) + '</span>',
        accent: below ? 'var(--red)' : 'var(--green)', dim: below ? 'var(--red-dim)' : 'var(--green-dim)' })
    ]);
  }

  function renderTable() {
    var rows = allRows();
    var h = '<thead><tr><th>Case</th><th class="r">Revenue</th><th class="r">vs base</th><th class="r">Gross margin</th>' +
      '<th class="r">EBITDA</th><th class="r">EBITDA %</th><th class="r">Net income</th><th class="r">Headcount</th><th>Status</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var tone = toneFor(r);
      h += '<tr><td class="cell-main">' + A.safe(r.name) + '<div class="cell-sub">' + A.safe(r.note || '') + '</div></td>' +
        '<td class="r">' + C.money(r.revenue) + '</td>' +
        '<td class="r ' + (r.revDelta >= 0 ? 'pos' : 'neg') + '">' + (r.id === 'base' ? '—' : C.signedMoney(r.revDelta)) + '</td>' +
        '<td class="r">' + C.pct(r.gmPct) + '</td><td class="r">' + C.money(r.ebitda) + '</td>' +
        '<td class="r">' + C.pct(r.ebitdaPct) + '</td><td class="r">' + C.money(r.net) + '</td>' +
        '<td class="r">' + C.num(r.headcount) + '</td>' +
        '<td><span class="badge ' + tone + '">' + (r.belowFloor ? 'Below floor' : 'Within policy') + '</span></td></tr>';
    });
    h += '</tbody>';
    A.html('scenTable', h);
    var spread = rows[1].revenue - rows[3].revenue;
    A.html('scenFoot', '<span>Revenue spread upside to stress <b class="num">' + C.money(spread) + '</b></span><span>·</span>' +
      '<span>EBITDA spread <b class="num">' + C.money(rows[1].ebitda - rows[3].ebitda) + '</b></span><span>·</span>' +
      '<span>Cases below floor <b class="num">' + rows.filter(function (r) { return r.belowFloor; }).length + '</b></span>');
  }

  function renderCharts() {
    var rows = allRows(), th = X.theme();
    X.bar('scenChart', {
      labels: rows.map(function (r) { return r.name; }),
      datasets: [
        { label: 'Revenue', data: rows.map(function (r) { return r.revenue; }), color: th.cyan },
        { label: 'EBITDA', data: rows.map(function (r) { return r.ebitda; }), color: th.teal }
      ],
      yTick: function (v) { return C.money(v); },
      tooltipCallbacks: { label: function (c) { return ' ' + c.dataset.label + ': ' + C.money(c.parsed.y); } }
    });
    X.bar('marginChart', {
      labels: rows.map(function (r) { return r.name; }),
      datasets: [
        { label: 'Gross margin %', data: rows.map(function (r) { return r.gmPct * 100; }), color: th.green },
        { label: 'EBITDA margin %', data: rows.map(function (r) { return r.ebitdaPct * 100; }), color: th.violet },
        { label: 'GM floor', data: rows.map(function () { return D.policy.grossMarginFloor * 100; }), color: th.red, type: 'line', tension: 0 },
        { label: 'EBITDA floor', data: rows.map(function () { return D.policy.ebitdaMarginFloor * 100; }), color: th.amber, type: 'line', tension: 0 }
      ],
      yTick: function (v) { return v.toFixed(0) + '%'; },
      tooltipCallbacks: { label: function (c) { return ' ' + c.dataset.label + ': ' + c.parsed.y.toFixed(1) + '%'; } }
    });
  }

  function renderCards() {
    var rows = allRows(), base = rows[0];
    A.html('scenCards', rows.map(function (r) {
      var tone = toneFor(r);
      var active = A.state.scenarioId === r.id;
      return '<div class="insight ' + tone + '" style="flex-direction:column;gap:9px;margin:0">' +
        '<div style="display:flex;align-items:center;gap:8px"><div class="insight-title" style="flex:1">' + A.safe(r.name) + '</div>' +
        (active ? '<span class="badge ' + tone + '">Active</span>' : '') + '</div>' +
        '<div class="insight-text">' + A.safe(r.note || '') + '</div>' +
        '<div class="kv"><span class="k">Revenue</span><span class="v">' + C.money(r.revenue) + '</span>' +
        '<span class="k">vs base</span><span class="v ' + (r.revDelta >= 0 ? 'pos' : 'neg') + '">' + (r.id === 'base' ? '—' : C.signedMoney(r.revDelta)) + '</span>' +
        '<span class="k">EBITDA %</span><span class="v">' + C.pct(r.ebitdaPct) + '</span>' +
        '<span class="k">Headcount</span><span class="v">' + C.num(r.headcount) + '</span></div>' +
        (r.id === 'custom' ? '<button class="btn sm" disabled style="opacity:.6">Preview only</button>' :
          '<button class="btn sm ' + (active ? '' : 'primary') + '" data-scen="' + r.id + '">' + (active ? 'Active case' : 'Activate') + '</button>') +
        '</div>';
    }).join(''));
    A.qa('[data-scen]').forEach(function (b) {
      A.on(b, 'click', function () {
        A.state.scenarioId = b.getAttribute('data-scen');
        A.save();
        var sel = A.byId('ctxScenario'); if (sel) sel.value = A.state.scenarioId;
        A.renderAll();
        A.toast('Scenario applied', A.scenario().name + ' now drives every page.', 'success');
        render();
      });
    });
    A.refreshIcons();
  }

  function fmtField(f, v) {
    if (f.kind === 'pct') return (v >= 0 ? '+' : '') + (v * 100).toFixed(2) + '%';
    return (v >= 0 ? '+' : '') + C.num(v);
  }

  function renderCustomControls() {
    A.html('customControls', FIELDS.map(function (f) {
      var v = A.state.customCase[f.key];
      return '<div class="slider-row"><div class="slider-head">' +
        '<span class="slider-name">' + f.label + '</span><span class="slider-hint">' + f.hint + '</span>' +
        '<span class="slider-val" id="cv-' + f.key + '">' + fmtField(f, v) + '</span></div>' +
        '<input type="range" data-field="' + f.key + '" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" value="' + v + '" aria-label="' + f.label + '">' +
        '<div class="slider-scale"><span>' + fmtField(f, f.min) + '</span><span>' + fmtField(f, f.max) + '</span></div></div>';
    }).join(''));
    A.qa('#customControls input[type=range]').forEach(function (inp) {
      var key = inp.getAttribute('data-field');
      var f = FIELDS.filter(function (x) { return x.key === key; })[0];
      A.on(inp, 'input', function () {
        A.state.customCase[key] = parseFloat(inp.value);
        A.save();
        A.html('cv-' + key, fmtField(f, parseFloat(inp.value)));
        renderImpact();
        A.html('customChip', isCustom() ? 'Modified' : 'Base');
        A.refreshIcons();
      });
      A.on(inp, 'change', render);
    });
  }

  function renderImpact() {
    var base = baseCompare().rows[0];
    var custom = customRow();
    var ok = custom.gmPct >= D.policy.grossMarginFloor && custom.ebitdaPct >= D.policy.ebitdaMarginFloor;
    var h = '<div class="kv">' +
      '<span class="k">Revenue</span><span class="v">' + C.money(custom.revenue) + '</span>' +
      '<span class="k">vs base</span><span class="v ' + (custom.revenue - base.revenue >= 0 ? 'pos' : 'neg') + '">' + C.signedMoney(custom.revenue - base.revenue) + '</span>' +
      '<span class="k">Gross margin</span><span class="v">' + C.pct(custom.gmPct) + '</span>' +
      '<span class="k">EBITDA</span><span class="v">' + C.money(custom.ebitda) + '</span>' +
      '<span class="k">EBITDA margin</span><span class="v">' + C.pct(custom.ebitdaPct) + '</span>' +
      '<span class="k">Net income</span><span class="v">' + C.money(custom.net) + '</span>' +
      '<span class="k">Headcount</span><span class="v">' + C.num(custom.headcount) + '</span>' +
      '</div>' +
      '<div class="insight ' + (ok ? 'green' : 'red') + '" style="margin-top:12px"><div class="insight-ico">' + A.icon(ok ? 'shield-check' : 'shield-alert') + '</div>' +
      '<div style="flex:1"><div class="insight-title">' + (ok ? 'Inside policy guardrails' : 'Breaches a policy floor') + '</div>' +
      '<div class="insight-text">' + (ok
        ? 'The custom case keeps gross margin above ' + C.pct(D.policy.grossMarginFloor) + ' and EBITDA margin above ' + C.pct(D.policy.ebitdaMarginFloor) + '.'
        : 'The case falls below the gross margin floor of ' + C.pct(D.policy.grossMarginFloor) + ' or the EBITDA floor of ' + C.pct(D.policy.ebitdaMarginFloor) + '. Review the mitigation playbook.') + '</div></div></div>';
    A.html('customImpact', h);
    A.html('customChip', isCustom() ? 'Modified' : 'Base');
    A.refreshIcons();
  }

  function renderPlaybook() {
    var rows = allRows(), base = rows[0];
    var items = rows.map(function (r) {
      var actions = [];
      if (r.id === 'upside') actions = ['Accelerate the enterprise AE pod and platform land-and-expand.', 'Protect advisory rate uplift; avoid discounting.', 'Fund incremental delivery capacity from upside margin.'];
      else if (r.id === 'downside') actions = ['Pause low-priority support hires (H-06).', 'Tighten discretionary advisory spend and subcontracting.', 'Bring forward collections and reprioritise the top-20 accounts.'];
      else if (r.id === 'stress') actions = ['Trigger the liquidity-committee mitigation pack.', 'Freeze non-critical capex and contractor spend.', 'Re-baseline the plan to the stress revenue curve.'];
      else if (r.id === 'custom') actions = ['Custom case preview — validate with FP&A before activating.', 'Check covenant and liquidity headroom against the change.', 'Document assumptions in the board pack.'];
      else actions = ['Deliver the board-approved driver plan.', 'Monitor the ±' + C.pct(D.policy.varianceTolerance, 1) + ' variance tolerance monthly.', 'Reforecast on any revenue miss greater than ' + C.pct(D.policy.reforecastTrigger) + '.'];
      return '<div class="insight ' + toneFor(r) + '"><div class="insight-ico">' + A.icon(r.id === 'stress' ? 'shield-alert' : 'compass') + '</div>' +
        '<div style="flex:1"><div class="insight-title">' + A.safe(r.name) + ' · ' + C.signedMoney(r.revDelta) + ' revenue vs base</div>' +
        '<div class="insight-text">' + actions.join(' ') + '</div>' +
        '<div class="insight-meta"><span class="badge ' + toneFor(r) + '">' + C.pct(r.ebitdaPct) + ' EBITDA</span>' +
        '<span class="badge neutral">' + C.num(r.headcount) + ' headcount</span></div></div></div>';
    }).join('');
    A.html('playbook', items);
    A.refreshIcons();
  }

  function render() {
    renderKpis();
    renderTable();
    renderCharts();
    renderCards();
    renderCustomControls();
    renderImpact();
    renderPlaybook();
    A.html('discText', D.disclaimer);
    A.refreshIcons();
  }

  A.boot({ active: 'scenarios', crumb: 'Scenario Lab', render: render });
  A.scopePicker('scopePicker', A.scope());

  A.on(A.byId('customReset'), 'click', function () {
    A.state.customCase = Object.assign({}, BASE_CUSTOM);
    A.save(); render();
    A.toast('Custom case reset', 'All drivers returned to the base plan.', 'info');
  });
  A.on(A.byId('customApply'), 'click', function () {
    A.save();
    A.toast(isCustom() ? 'Custom case saved' : 'Base case retained',
      isCustom() ? 'Saved to this workspace for the session.' : 'No driver has been changed.', 'success');
  });
  A.on(A.byId('exportBtn'), 'click', function () {
    var rows = allRows();
    A.csv('fpa-scenarios.csv', ['Case', 'Revenue', 'Gross margin %', 'EBITDA', 'EBITDA %', 'Net income', 'Headcount', 'Revenue vs base', 'Below floor'],
      rows.map(function (r) {
        return [r.name, Math.round(r.revenue), (r.gmPct * 100).toFixed(1), Math.round(r.ebitda),
          (r.ebitdaPct * 100).toFixed(1), Math.round(r.net), r.headcount, Math.round(r.revDelta), r.belowFloor ? 'Yes' : 'No'];
      }));
  });
  A.on(A.byId('reportBtn'), 'click', A.report);
})();
