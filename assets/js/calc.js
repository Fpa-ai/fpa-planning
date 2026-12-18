/* ============================================================================
   FPA AI — FP&A Planning Studio · calculation engine
   Single source of truth for every number the UI shows. The budget builder,
   rolling forecast, variance analysis, scenario lab and copilot all read from
   here, so no two pages can disagree.
   ========================================================================== */
window.FPC = (function () {
  'use strict';
  var D = window.FPD;
  var C = {};

  /* ------------------------------------------------------------ formatting -- */
  C.money = function (v, compact) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    var neg = v < 0, a = Math.abs(v);
    var s;
    if (compact === false) s = a.toLocaleString('en-US', { maximumFractionDigits: 0 });
    else if (a >= 1e9) s = (a / 1e9).toFixed(2) + 'B';
    else if (a >= 1e6) s = (a / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M';
    else if (a >= 1e3) s = (a / 1e3).toFixed(1) + 'K';
    else s = a.toFixed(0);
    return (neg ? '-$' : '$') + s;
  };
  C.moneyFull = function (v) { return (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US'); };
  C.pct = function (v, dp) { if (v === null || v === undefined || isNaN(v)) return '—'; return (v * 100).toFixed(dp === undefined ? 1 : dp) + '%'; };
  C.num = function (v, dp) { if (v === null || v === undefined || isNaN(v)) return '—'; return v.toLocaleString('en-US', { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 }); };
  C.signedPct = function (v, dp) { var s = C.pct(Math.abs(v), dp); return (v >= 0 ? '+' : '-') + s; };
  C.signedMoney = function (v) { return (v >= 0 ? '+' : '-') + C.money(Math.abs(v)); };
  C.deltaClass = function (v, invertGood) {
    if (Math.abs(v) < 1e-9) return 'flat';
    var good = invertGood ? v < 0 : v > 0;
    return good ? 'up' : 'down';
  };

  /* --------------------------------------------------- annual plan anchors --
     Revenue is derived bottom-up from the volume x price drivers so the
     budget grid and the driver cards always reconcile.                     */
  var ANNUAL = {};
  (function () {
    var total = 0;
    D.segments.forEach(function (s) {
      var d = s.drivers, annual;
      if (s.id === 'adv') annual = d.billableFte * d.utilisation * d.ratePerHour * d.hoursPerMonth * 12;
      else if (s.id === 'mfd') annual = d.contracts * d.arpu * 12;
      else annual = d.seats * d.pricePerSeat * 12;
      ANNUAL[s.id] = annual; total += annual;
    });
    ANNUAL.revenue = total;
    ANNUAL.cogs = D.segments.reduce(function (a, s) { return a + ANNUAL[s.id] * s.cogsPct; }, 0);
    ANNUAL.gross = ANNUAL.revenue - ANNUAL.cogs;
    /* Opex is sized so plan EBITDA margin lands on the policy target band. */
    ANNUAL.opex = Math.round(ANNUAL.gross - ANNUAL.revenue * 0.163);
    ANNUAL.ebitda = ANNUAL.gross - ANNUAL.opex;
    ANNUAL.da = 4600000;
    ANNUAL.ebit = ANNUAL.ebitda - ANNUAL.da;
    ANNUAL.interest = 1900000;
    ANNUAL.pbt = ANNUAL.ebit - ANNUAL.interest;
    ANNUAL.tax = Math.max(0, ANNUAL.pbt * D.org.taxRate);
    ANNUAL.net = ANNUAL.pbt - ANNUAL.tax;
    ANNUAL.seasonSum = {};
    D.segments.forEach(function (s) {
      ANNUAL.seasonSum[s.id] = s.season.reduce(function (a, b) { return a + b; }, 0);
    });
  })();
  C.annual = ANNUAL;
  C.version = function (id) { return ANNUAL[id]; };

  /* --------------------------------------------------------- entity scope -- */
  C.entity = function (id) {
    for (var i = 0; i < D.entities.length; i++) if (D.entities[i].id === id) return D.entities[i];
    return D.entities[0];
  };
  C.weight = function (entityId) { return C.entity(entityId).weight; };

  /* -------------------------------------------------- actual-vs-plan bias --
     Deliberate, deterministic story: Platform and Managed FP&A are beating
     plan, Advisory softened in Jul/Aug, Training is missing on price.       */
  var REV_BIAS = { adv: 0.012, mfd: 0.021, plat: 0.038, trn: -0.041 };
  var ADV_Q3_DIP = { 6: -0.058, 7: -0.071 };
  var OPEX_BIAS = { sales: 0.043, prod: 0.022, fin: -0.011, people: 0.006, it: 0.018, gna: -0.024 };

  function revBias(segId, m) {
    var b = REV_BIAS[segId] || 0;
    if (segId === 'adv' && ADV_Q3_DIP[m] !== undefined) b += ADV_Q3_DIP[m];
    return b;
  }

  /* ------------------------------------------------------- revenue engine -- */
  /* version: 'plan' | 'actual' | 'forecast' | 'prior'                       */
  C.segmentMonth = function (segId, m, version, entityId, scen) {
    var seg = null;
    D.segments.forEach(function (s) { if (s.id === segId) seg = s; });
    if (!seg) return 0;
    var base = ANNUAL[segId] * seg.season[m] / ANNUAL.seasonSum[segId];
    var w = C.weight(entityId || 'all');
    var v = base * w;

    if (version === 'prior') {
      var py = { adv: 1.155, mfd: 1.121, plat: 1.243, trn: 1.031 };
      v = v / (py[segId] || 1.13) * (1 + D.signed('py' + segId + m, 0.021));
      return v;
    }
    if (version === 'plan') return applyScenario(v, segId, m, scen, 'plan');

    /* actual / forecast */
    var bias = revBias(segId, m);
    var noise = D.signed('rev' + segId + m, 0.031);
    v = v * (1 + bias + noise);
    if (version === 'forecast' && m > D.closedThrough) {
      /* open months follow the latest estimate (L1) drift, not the raw plan */
      v = v * (1 + (REV_BIAS[segId] || 0) * 0.35);
    }
    return applyScenario(v, segId, m, scen, version);
  };

  function applyScenario(v, segId, m, scen, version) {
    if (!scen || scen.id === 'base') return v;
    var openFactor = (version === 'plan') ? 1 : (m > D.closedThrough ? 1 : 0.25);
    return v * (1 + (scen.revGrowth + scen.priceDelta + scen.fxImpact) * openFactor);
  }

  /* --------------------------------------------------------- opex engine --- */
  C.deptMonth = function (deptId, m, version, entityId, scen) {
    var dept = null;
    D.departments.forEach(function (d) { if (d.id === deptId) dept = d; });
    if (!dept) return 0;
    /* opex spread evenly with a small Q1/Q4 loading (bonus accruals, true-ups) */
    var shape = [1.03, 0.99, 0.98, 0.99, 1.00, 1.00, 0.99, 0.99, 1.00, 1.01, 1.01, 1.01];
    var base = ANNUAL.opex * dept.share * shape[m] / 12;
    var w = C.weight(entityId || 'all');
    var v = base * w;

    if (version === 'prior') return v / 1.094 * (1 + D.signed('pyopex' + deptId + m, 0.024));
    if (version === 'plan') return v * scenFactor(scen, 'opex');

    var bias = OPEX_BIAS[deptId] || 0;
    v = v * (1 + bias + D.signed('opex' + deptId + m, 0.036));
    if (version === 'forecast' && m > D.closedThrough) v = v * (1 - bias * 0.4);
    return v * scenFactor(scen, 'opex');
  };

  function scenFactor(scen, kind) {
    if (!scen || scen.id === 'base') return 1;
    if (kind === 'opex') return 1 + scen.cogsInflation * 0.8 + (scen.headcountDelta / 940) * 0.6;
    return 1 + scen.cogsInflation;
  }

  /* --------------------------------------------------------- headcount ----- */
  C.headcountMonth = function (m, version, entityId, scen) {
    var w = C.weight(entityId || 'all');
    var ramp = [884, 890, 897, 903, 909, 915, 921, 926, 931, 935, 938, 940];
    var base = ramp[m] * w;
    if (version === 'prior') base = (ramp[m] - 74) * w;
    if (version === 'actual' || version === 'forecast') base = base * (1 + D.signed('hc' + m, 0.006));
    if (scen && scen.id !== 'base') {
      var f = m > D.closedThrough ? 1 : 0.3;
      base += scen.headcountDelta * w * f;
    }
    return Math.round(base);
  };
  C.opexHeadMonth = function (m, version, entityId, scen) {
    var total = C.headcountMonth(m, version, entityId, scen);
    return Math.max(1, Math.round(total - D.deliveryHead * C.weight(entityId || 'all')));
  };

  /* ---------------------------------------------------------- month row ---- */
  function monthRow(m, version, entityId, scen, w) {
    var rev = {}, cogs = {}, opex = {};
    var revT = 0, cogsT = 0, opexT = 0;
    D.segments.forEach(function (s) {
      var r = C.segmentMonth(s.id, m, version, entityId, scen);
      rev[s.id] = r; revT += r;
      var c = r * s.cogsPct * scenFactor(scen, 'cogs');
      cogs[s.id] = c; cogsT += c;
    });
    D.departments.forEach(function (d) {
      var o = C.deptMonth(d.id, m, version, entityId, scen);
      opex[d.id] = o; opexT += o;
    });
    var gross = revT - cogsT;
    var ebitda = gross - opexT;
    var da = ANNUAL.da * w / 12 * (1 + D.signed('da' + m, 0.01));
    var ebit = ebitda - da;
    var interest = ANNUAL.interest * w / 12;
    var pbt = ebit - interest;
    var tax = Math.max(0, pbt * D.org.taxRate);
    var net = pbt - tax;
    var hc = C.headcountMonth(m, version, entityId, scen);
    return {
      m: m, label: D.months[m], long: D.monthsLong[m], quarter: D.quarters[Math.floor(m / 3)],
      state: m <= D.closedThrough ? 'actual' : (m === D.currentMonth ? 'in-flight' : 'forecast'),
      revenue: rev, revenueTotal: revT, cogs: cogs, cogsTotal: cogsT,
      cogsLines: { labour: cogsT * 0.71, subcon: cogsT * 0.19, hosting: cogsT * 0.10 },
      gross: gross, gmPct: revT ? gross / revT : 0,
      opex: opex, opexTotal: opexT, opexPct: revT ? opexT / revT : 0,
      ebitda: ebitda, ebitdaPct: revT ? ebitda / revT : 0,
      da: da, ebit: ebit, ebitPct: revT ? ebit / revT : 0,
      interest: interest, pbt: pbt, tax: tax, net: net, netPct: revT ? net / revT : 0,
      headcount: hc, revPerFte: hc ? revT * 12 / hc : 0
    };
  }
  C.monthRow = monthRow;

  /* ============================================================== model ==== */
  /* Builds one full monthly P&L model for a version / entity / scenario.     */
  C.build = function (opts) {
    opts = opts || {};
    var version = opts.version || 'forecast';
    var entityId = opts.entityId || 'all';
    var scen = opts.scenario || D.scenarioPresets.base;
    var w = C.weight(entityId);
    var months = [], i;
    for (i = 0; i < 12; i++) months.push(monthRow(i, version, entityId, scen, w));

    var t = {
      revenue: 0, cogs: 0, gross: 0, opex: 0, ebitda: 0, da: 0, ebit: 0,
      interest: 0, pbt: 0, tax: 0, net: 0,
      bySeg: {}, byDept: {}, byCogsLine: { labour: 0, subcon: 0, hosting: 0 }
    };
    D.segments.forEach(function (s) { t.bySeg[s.id] = 0; });
    D.departments.forEach(function (d) { t.byDept[d.id] = 0; });
    for (i = 0; i < 12; i++) {
      var mo = months[i];
      t.revenue += mo.revenueTotal; t.cogs += mo.cogsTotal; t.gross += mo.gross;
      t.opex += mo.opexTotal; t.ebitda += mo.ebitda; t.da += mo.da; t.ebit += mo.ebit;
      t.interest += mo.interest; t.pbt += mo.pbt; t.tax += mo.tax; t.net += mo.net;
      D.segments.forEach(function (s) { t.bySeg[s.id] += mo.revenue[s.id]; });
      D.departments.forEach(function (d) { t.byDept[d.id] += mo.opex[d.id]; });
      t.byCogsLine.labour += mo.cogsLines.labour;
      t.byCogsLine.subcon += mo.cogsLines.subcon;
      t.byCogsLine.hosting += mo.cogsLines.hosting;
    }
    t.gmPct = t.revenue ? t.gross / t.revenue : 0;
    t.opexPct = t.revenue ? t.opex / t.revenue : 0;
    t.ebitdaPct = t.revenue ? t.ebitda / t.revenue : 0;
    t.ebitPct = t.revenue ? t.ebit / t.revenue : 0;
    t.netPct = t.revenue ? t.net / t.revenue : 0;
    t.headcount = months[11].headcount;
    t.avgHeadcount = Math.round(months.reduce(function (a, x) { return a + x.headcount; }, 0) / 12);
    t.revPerFte = t.avgHeadcount ? t.revenue / t.avgHeadcount : 0;

    t.quarters = [0, 1, 2, 3].map(function (q) {
      var slice = months.slice(q * 3, q * 3 + 3);
      var sum = function (f) { return slice.reduce(function (a, x) { return a + f(x); }, 0); };
      var qq = {
        q: D.quarters[q], label: D.quarters[q] + ' FY' + String(D.fy).slice(2), index: q,
        revenue: sum(function (x) { return x.revenueTotal; }),
        cogs: sum(function (x) { return x.cogsTotal; }),
        gross: sum(function (x) { return x.gross; }),
        opex: sum(function (x) { return x.opexTotal; }),
        ebitda: sum(function (x) { return x.ebitda; }),
        net: sum(function (x) { return x.net; }),
        bySeg: {}
      };
      D.segments.forEach(function (s) {
        qq.bySeg[s.id] = slice.reduce(function (a, x) { return a + x.revenue[s.id]; }, 0);
      });
      qq.state = (q * 3 + 2 <= D.closedThrough) ? 'actual' : (q * 3 <= D.closedThrough ? 'partial' : 'forecast');
      qq.gmPct = qq.revenue ? qq.gross / qq.revenue : 0;
      qq.ebitdaPct = qq.revenue ? qq.ebitda / qq.revenue : 0;
      qq.netPct = qq.revenue ? qq.net / qq.revenue : 0;
      return qq;
    });

    return { version: version, entityId: entityId, scenario: scen, months: months, totals: t, weight: w };
  };

  /* convenience: the four standard views for one scope */
  C.views = function (entityId, scen) {
    return {
      plan: C.build({ version: 'plan', entityId: entityId, scenario: scen }),
      actual: C.build({ version: 'actual', entityId: entityId, scenario: scen }),
      forecast: C.build({ version: 'forecast', entityId: entityId, scenario: scen }),
      prior: C.build({ version: 'prior', entityId: entityId, scenario: scen })
    };
  };

  /* YTD slice of a model (closed months only) */
  C.ytd = function (model, through) {
    var n = (through === undefined ? D.closedThrough : through) + 1;
    var slice = model.months.slice(0, n);
    var sum = function (f) { return slice.reduce(function (a, x) { return a + f(x); }, 0); };
    var out = {
      months: n, revenue: sum(function (x) { return x.revenueTotal; }),
      cogs: sum(function (x) { return x.cogsTotal; }), gross: sum(function (x) { return x.gross; }),
      opex: sum(function (x) { return x.opexTotal; }), ebitda: sum(function (x) { return x.ebitda; }),
      net: sum(function (x) { return x.net; }), bySeg: {}, byDept: {}
    };
    D.segments.forEach(function (s) { out.bySeg[s.id] = slice.reduce(function (a, x) { return a + x.revenue[s.id]; }, 0); });
    D.departments.forEach(function (d) { out.byDept[d.id] = slice.reduce(function (a, x) { return a + x.opex[d.id]; }, 0); });
    out.gmPct = out.revenue ? out.gross / out.revenue : 0;
    out.ebitdaPct = out.revenue ? out.ebitda / out.revenue : 0;
    out.netPct = out.revenue ? out.net / out.revenue : 0;
    return out;
  };

  /* ============================================================ variance === */
  /* Line-by-line variance between two models over a period scope.            */
  var LINE_DEFS = [
    { id: 'revenue', label: 'Total revenue', kind: 'tot', cost: false },
    { id: 'adv', label: 'Advisory Services', kind: 'seg', cost: false },
    { id: 'mfd', label: 'Managed FP&A', kind: 'seg', cost: false },
    { id: 'plat', label: 'Analytics Platform', kind: 'seg', cost: false },
    { id: 'trn', label: 'Training & Enablement', kind: 'seg', cost: false },
    { id: 'cogs', label: 'Cost of services', kind: 'tot', cost: true },
    { id: 'gross', label: 'Gross profit', kind: 'tot', cost: false },
    { id: 'opex', label: 'Operating expenses', kind: 'tot', cost: true },
    { id: 'sales', label: 'Sales & Marketing', kind: 'dept', cost: true },
    { id: 'prod', label: 'Product & Engineering', kind: 'dept', cost: true },
    { id: 'fin', label: 'Finance, Legal & FP&A', kind: 'dept', cost: true },
    { id: 'people', label: 'People & Culture', kind: 'dept', cost: true },
    { id: 'it', label: 'IT & Infrastructure', kind: 'dept', cost: true },
    { id: 'gna', label: 'Corporate & G&A', kind: 'dept', cost: true },
    { id: 'ebitda', label: 'EBITDA', kind: 'tot', cost: false },
    { id: 'net', label: 'Net income', kind: 'tot', cost: false }
  ];
  C.lineDefs = LINE_DEFS;

  function lineValue(model, def, mFrom, mTo) {
    var slice = model.months.slice(mFrom, mTo + 1), v = 0;
    slice.forEach(function (x) {
      if (def.kind === 'seg') v += x.revenue[def.id] || 0;
      else if (def.kind === 'dept') v += x.opex[def.id] || 0;
      else v += x[def.id] || 0;
    });
    return v;
  }
  C.lineValue = lineValue;

  /* scope: 'ytd' | 'qtd' | 'fy' | 'm0'..'m11' | 'q0'..'q3' */
  C.scopeRange = function (scope) {
    if (!scope || scope === 'fy') return [0, 11];
    if (scope === 'ytd') return [0, D.closedThrough];
    if (scope === 'qtd') { var q = Math.floor(D.currentMonth / 3); return [q * 3, q * 3 + 2]; }
    if (/^m\d+$/.test(scope)) { var m = parseInt(scope.slice(1), 10); return [m, m]; }
    if (/^q\d$/.test(scope)) { var qi = parseInt(scope.slice(1), 10); return [qi * 3, qi * 3 + 2]; }
    return [0, 11];
  };
  C.scopeLabel = function (scope) {
    var r = C.scopeRange(scope);
    if (r[0] === 0 && r[1] === 11) return 'FY2026';
    if (scope === 'ytd') return 'YTD · Jan–' + D.months[r[1]];
    if (r[0] === r[1]) return D.monthsLong[r[0]] + ' 2026';
    return D.months[r[0]] + '–' + D.months[r[1]] + ' 2026';
  };

  C.variance = function (entityId, scen, scope, baseVersion, compVersion) {
    var r = C.scopeRange(scope);
    var base = C.build({ version: baseVersion || 'plan', entityId: entityId, scenario: scen });
    var comp = C.build({ version: compVersion || 'actual', entityId: entityId, scenario: scen });
    var rows = LINE_DEFS.map(function (def) {
      var b = lineValue(base, def, r[0], r[1]);
      var c = lineValue(comp, def, r[0], r[1]);
      var diff = c - b;
      var rel = b ? diff / Math.abs(b) : 0;
      var fav = def.cost ? -diff : diff;
      var abs = Math.abs(rel);
      return {
        id: def.id, label: def.label, kind: def.kind, cost: def.cost,
        base: b, comp: c, diff: diff, fav: fav, pct: rel,
        tolerance: abs > D.policy.varianceTolerance,
        status: abs > D.policy.varianceTolerance * 1.8 ? 'red' : (abs > D.policy.varianceTolerance ? 'amber' : 'green')
      };
    });
    return { scope: scope, range: r, label: C.scopeLabel(scope), rows: rows, base: base, comp: comp };
  };

  /* --------------------------------------------- price / volume / mix ----- */
  C.pvm = function (entityId, scen, scope) {
    var r = C.scopeRange(scope);
    var plan = C.build({ version: 'plan', entityId: entityId, scenario: scen });
    var act = C.build({ version: 'actual', entityId: entityId, scenario: scen });
    return D.segments.map(function (s) {
      var pb = lineValue(plan, { kind: 'seg', id: s.id }, r[0], r[1]);
      var ab = lineValue(act, { kind: 'seg', id: s.id }, r[0], r[1]);
      var diff = ab - pb;
      var denom = (s.pvm.price + s.pvm.volume + s.pvm.mix) || 1;
      return {
        id: s.id, name: s.name, hex: s.hex, plan: pb, actual: ab, diff: diff,
        pct: pb ? diff / pb : 0,
        price: diff * (s.pvm.price / denom),
        volume: diff * (s.pvm.volume / denom),
        mix: diff * (s.pvm.mix / denom),
        weights: s.pvm
      };
    });
  };

  /* ------------------------------------------ revenue bridge PY -> CY ----- */
  C.bridge = function (entityId, scen) {
    var prior = C.build({ version: 'prior', entityId: entityId, scenario: scen });
    var fc = C.build({ version: 'forecast', entityId: entityId, scenario: scen });
    var py = prior.totals.revenue, cy = fc.totals.revenue;
    var delta = cy - py;
    var vol = 0, price = 0, mix = 0, newBiz = 0;
    D.segments.forEach(function (s) {
      var p = prior.totals.bySeg[s.id], c = fc.totals.bySeg[s.id], d = c - p;
      price += d * 0.31; vol += d * 0.44; mix += d * 0.14; newBiz += d * 0.11;
    });
    var fx = (scen && scen.id !== 'base') ? delta * scen.fxImpact * 4 : delta * -0.012;
    return {
      prior: py, current: cy, delta: delta, growth: py ? delta / py : 0,
      steps: [
        { label: 'FY2025 actual', value: py, kind: 'base' },
        { label: 'Volume / seats', value: vol, kind: 'delta' },
        { label: 'Price & rate', value: price, kind: 'delta' },
        { label: 'Segment mix', value: mix, kind: 'delta' },
        { label: 'New logos', value: newBiz, kind: 'delta' },
        { label: 'FX translation', value: fx, kind: 'delta' },
        { label: 'FY2026 outlook', value: cy, kind: 'end' }
      ]
    };
  };

  /* ================================================================= KPI === */
  C.kpis = function (entityId, scen) {
    var v = C.views(entityId, scen);
    var ytdA = C.ytd(v.actual), ytdP = C.ytd(v.plan), ytdPy = C.ytd(v.prior);
    var fc = v.forecast.totals, pl = v.plan.totals;
    return {
      revenueYtd: ytdA.revenue,
      revenueYtdVar: ytdA.revenue - ytdP.revenue,
      revenueYtdPct: ytdP.revenue ? (ytdA.revenue - ytdP.revenue) / ytdP.revenue : 0,
      revenueYoy: ytdPy.revenue ? (ytdA.revenue - ytdPy.revenue) / ytdPy.revenue : 0,
      fyRevenue: fc.revenue, fyPlan: pl.revenue,
      attainment: pl.revenue ? fc.revenue / pl.revenue : 0,
      fyVar: fc.revenue - pl.revenue,
      gmYtd: ytdA.gmPct, gmPlan: ytdP.gmPct, gmFc: fc.gmPct,
      ebitdaYtd: ytdA.ebitda, ebitdaPctYtd: ytdA.ebitdaPct,
      ebitdaFc: fc.ebitda, ebitdaPctFc: fc.ebitdaPct,
      opexYtd: ytdA.opex,
      opexPctYtd: ytdA.revenue ? ytdA.opex / ytdA.revenue : 0,
      opexPctPlan: ytdP.revenue ? ytdP.opex / ytdP.revenue : 0,
      netFc: fc.net, netPctFc: fc.netPct,
      headcount: v.forecast.totals.headcount, headcountPlan: v.plan.totals.headcount,
      revPerFte: fc.revPerFte,
      accuracy: D.checkpoints[1].accuracy,
      series: {
        revenue: v.actual.months.map(function (x) { return x.revenueTotal; }),
        planRevenue: v.plan.months.map(function (x) { return x.revenueTotal; }),
        fcRevenue: v.forecast.months.map(function (x) { return x.revenueTotal; }),
        priorRevenue: v.prior.months.map(function (x) { return x.revenueTotal; }),
        ebitda: v.forecast.months.map(function (x) { return x.ebitda; }),
        planEbitda: v.plan.months.map(function (x) { return x.ebitda; }),
        gm: v.forecast.months.map(function (x) { return x.gmPct * 100; }),
        planGm: v.plan.months.map(function (x) { return x.gmPct * 100; }),
        opex: v.forecast.months.map(function (x) { return x.opexTotal; }),
        planOpex: v.plan.months.map(function (x) { return x.opexTotal; }),
        net: v.forecast.months.map(function (x) { return x.net; }),
        headcount: v.forecast.months.map(function (x) { return x.headcount; })
      },
      views: v
    };
  };

  /* =================================================== rolling forecast === */
  /* 18-month rolling horizon: FY2026 actual/forecast plus FY2027 H1.        */
  C.rolling = function (entityId, scen) {
    var fc = C.build({ version: 'forecast', entityId: entityId, scenario: scen });
    var out = [], i;
    for (i = 0; i < 12; i++) {
      var mo = fc.months[i];
      out.push({
        idx: i, year: D.fy, m: i, label: D.months[i], fy: 'FY26',
        quarter: D.quarters[Math.floor(i / 3)], state: mo.state,
        revenue: mo.revenueTotal, ebitda: mo.ebitda, net: mo.net,
        gmPct: mo.gmPct, headcount: mo.headcount
      });
    }
    /* FY27 H1: carry the exit run-rate forward with a modest growth ramp */
    var exit = fc.months.slice(9, 12).reduce(function (a, x) { return a + x.revenueTotal; }, 0) / 3;
    var growth = [0.021, 0.024, 0.028, 0.031, 0.033, 0.036];
    for (i = 0; i < 6; i++) {
      var rev = exit * (1 + growth[i]) * (D.segments[0].season[i] / 1.02);
      var gm = fc.totals.gmPct + 0.004 * (i + 1);
      var opex = fc.months[11].opexTotal * (1 + 0.006 * (i + 1));
      var ebitda = rev * gm - opex;
      out.push({
        idx: 12 + i, year: D.fy + 1, m: i, label: D.months[i], fy: 'FY27',
        quarter: D.quarters[Math.floor(i / 3)], state: 'rolling',
        revenue: rev, ebitda: ebitda, net: ebitda * 0.62,
        gmPct: gm, headcount: fc.months[11].headcount + 5 * (i + 1)
      });
    }
    return {
      months: out,
      fy26: fc.totals.revenue,
      fy27h1: out.slice(12).reduce(function (a, x) { return a + x.revenue; }, 0),
      exitArr: exit * 12,
      checkpoints: D.checkpoints
    };
  };

  /* ======================================================= scenario lab ==== */
  C.scenarioCompare = function (entityId, custom) {
    var presets = ['base', 'upside', 'downside', 'stress'].map(function (k) { return D.scenarioPresets[k]; });
    if (custom) presets[0] = Object.assign({}, presets[0], custom, { id: 'custom', name: 'Custom case' });
    var rows = presets.map(function (p) {
      var m = C.build({ version: 'forecast', entityId: entityId, scenario: p });
      var t = m.totals;
      return {
        id: p.id, name: p.name, note: p.note, preset: p,
        revenue: t.revenue, gross: t.gross, gmPct: t.gmPct,
        opex: t.opex, opexPct: t.opexPct, ebitda: t.ebitda, ebitdaPct: t.ebitdaPct,
        net: t.net, netPct: t.netPct, headcount: t.headcount, revPerFte: t.revPerFte,
        q4Revenue: t.quarters[3].revenue, q4Ebitda: t.quarters[3].ebitda,
        belowFloor: t.ebitdaPct < D.policy.ebitdaMarginFloor || t.gmPct < D.policy.grossMarginFloor,
        months: m.months
      };
    });
    var base = rows[0];
    rows.forEach(function (r) {
      r.revDelta = r.revenue - base.revenue;
      r.ebitdaDelta = r.ebitda - base.ebitda;
      r.netDelta = r.net - base.net;
      r.headDelta = r.headcount - base.headcount;
    });
    return { rows: rows, base: base };
  };

  /* ============================================================ workforce == */
  C.workforce = function (entityId, scen) {
    var w = C.weight(entityId || 'all');
    var fc = C.build({ version: 'forecast', entityId: entityId, scenario: scen });
    var pl = C.build({ version: 'plan', entityId: entityId, scenario: scen });
    var roles = D.roles.map(function (r) {
      var head = Math.round(r.head * w);
      if (scen && scen.id !== 'base') head = Math.max(0, Math.round(head + scen.headcountDelta * w * (r.head / 940)));
      return {
        id: r.id, name: r.name, band: r.band, head: head, planHead: Math.round(r.head * w),
        base: r.base, bonus: r.bonus, benefits: r.benefits,
        costPerHead: r.base * (1 + r.bonus + r.benefits),
        totalCost: head * r.base * (1 + r.bonus + r.benefits),
        attrition: r.attrition, attritionHead: Math.round(head * r.attrition)
      };
    });
    var deptHead = D.departments.map(function (d) {
      var head = Math.round(d.head * w);
      var planCost = pl.totals.byDept[d.id], fcCost = fc.totals.byDept[d.id];
      return {
        id: d.id, name: d.name, short: d.short, leader: d.leader, icon: d.icon, note: d.note,
        head: head, planHead: Math.round(d.head * w),
        costPerHead: head ? fcCost / head : 0,
        planCost: planCost, forecastCost: fcCost,
        variance: fcCost - planCost, variancePct: planCost ? (fcCost - planCost) / planCost : 0,
        shareOfOpex: fc.totals.opex ? fcCost / fc.totals.opex : 0
      };
    });
    var hiring = D.hiringPlan.map(function (h) {
      var role = null;
      D.roles.forEach(function (r) { if (r.id === h.role) role = r; });
      var deptName = h.dept;
      D.departments.forEach(function (d) { if (d.id === h.dept) deptName = d.name; });
      var paused = h.status === 'On hold' && scen && (scen.id === 'downside' || scen.id === 'stress');
      var reqs = paused ? 0 : h.reqs;
      return {
        id: h.id, dept: h.dept, deptName: deptName, roleName: role ? role.name : h.role,
        reqs: reqs, filled: Math.min(h.filled, reqs), open: Math.max(0, reqs - h.filled),
        status: paused ? 'Cancelled' : h.status, priority: h.priority, month: h.month, note: h.note,
        annualCost: reqs * (role ? role.base * (1 + role.bonus + role.benefits) : 100000) * w
      };
    });
    var roleHead = roles.reduce(function (a, r) { return a + r.head; }, 0);
    return {
      roles: roles, departments: deptHead, hiring: hiring,
      totalHead: fc.totals.headcount, planHead: pl.totals.headcount, roleHead: roleHead,
      opexHead: Math.max(1, fc.months[11].headcount - Math.round(D.deliveryHead * w)),
      deliveryHead: Math.round(D.deliveryHead * w),
      totalComp: roles.reduce(function (a, r) { return a + r.totalCost; }, 0),
      avgAttrition: roles.reduce(function (a, r) { return a + r.attrition * r.head; }, 0) / (roleHead || 1),
      attritionHead: roles.reduce(function (a, r) { return a + r.attritionHead; }, 0),
      openReqs: hiring.reduce(function (a, h) { return a + h.open; }, 0),
      hiringCost: hiring.reduce(function (a, h) { return a + h.annualCost; }, 0),
      capUtilisation: D.policy.headcountCap ? fc.totals.headcount / D.policy.headcountCap : 0,
      series: {
        headcount: fc.months.map(function (x) { return x.headcount; }),
        planHeadcount: pl.months.map(function (x) { return x.headcount; }),
        revPerFte: fc.months.map(function (x) { return x.revPerFte; })
      }
    };
  };

  /* ========================================================== benchmarks === */
  C.benchmarkTable = function (entityId, scen) {
    var k = C.kpis(entityId, scen);
    var fc = k.views.forecast.totals;
    var smPct = fc.revenue ? fc.byDept.sales / fc.revenue : 0;
    var ours = {
      'Gross margin': fc.gmPct * 100,
      'EBITDA margin': fc.ebitdaPct * 100,
      'Revenue per FTE': fc.revPerFte / 1000,
      'S&M as % of revenue': smPct * 100,
      'Forecast accuracy': k.accuracy,
      'Budget cycle length': 9
    };
    return D.benchmarks.map(function (b) {
      var v = ours[b.metric] !== undefined ? ours[b.metric] : b.ours;
      var gap = v - b.median;
      var good = b.better === 'high' ? gap >= 0 : gap <= 0;
      var tq = b.better === 'high'
        ? (b.topQuartile - b.median ? (v - b.median) / (b.topQuartile - b.median) : 1)
        : (b.median - b.topQuartile ? (b.median - v) / (b.median - b.topQuartile) : 1);
      return {
        metric: b.metric, unit: b.unit, median: b.median, topQuartile: b.topQuartile,
        ours: v, better: b.better, source: b.source, gap: gap, good: good,
        percentile: Math.max(0, Math.min(1, 0.5 + tq * 0.5)),
        band: tq >= 0.9 ? 'green' : (tq >= 0.4 ? 'amber' : 'red')
      };
    });
  };

  /* ============================================================== alerts === */
  C.alerts = function (entityId, scen) {
    var out = [];
    var v = C.variance(entityId, scen, 'ytd');
    v.rows.forEach(function (r) {
      if (!r.tolerance) return;
      out.push({
        id: 'VAR-' + r.id, severity: r.status === 'red' ? 'high' : 'medium',
        title: r.label + ' outside tolerance',
        text: r.label + ' is ' + C.signedMoney(r.diff) + ' (' + C.signedPct(r.pct) + ') versus plan for ' + v.label +
          '. Policy tolerance is ±' + C.pct(D.policy.varianceTolerance, 1) + '.',
        metric: C.signedPct(r.pct), tag: r.fav >= 0 ? 'Favourable' : 'Unfavourable',
        href: 'variance.html', icon: 'git-compare-arrows'
      });
    });
    var fc = C.build({ version: 'forecast', entityId: entityId, scenario: scen }).totals;
    if (fc.ebitdaPct < D.policy.ebitdaMarginFloor) {
      out.push({ id: 'POL-EBITDA', severity: 'high', title: 'EBITDA margin below policy floor',
        text: 'Full-year EBITDA margin is forecast at ' + C.pct(fc.ebitdaPct) + ' against a policy floor of ' +
          C.pct(D.policy.ebitdaMarginFloor) + '. Consider the downside mitigation pack.',
        metric: C.pct(fc.ebitdaPct), tag: 'Policy', href: 'scenarios.html', icon: 'shield-alert' });
    }
    if (fc.opexPct > D.policy.opexRatioCeiling) {
      out.push({ id: 'POL-OPEX', severity: 'medium', title: 'Operating expense ratio above ceiling',
        text: 'Opex ratio is ' + C.pct(fc.opexPct) + ' versus a ceiling of ' + C.pct(D.policy.opexRatioCeiling) + '.',
        metric: C.pct(fc.opexPct), tag: 'Policy', href: 'budget.html', icon: 'trending-up' });
    }
    var wf = C.workforce(entityId, scen);
    if (wf.totalHead > D.policy.headcountCap) {
      out.push({ id: 'POL-HC', severity: 'medium', title: 'Headcount above approved cap',
        text: 'Forecast headcount ' + C.num(wf.totalHead) + ' exceeds the approved cap of ' + C.num(D.policy.headcountCap) + '.',
        metric: C.num(wf.totalHead), tag: 'Workforce', href: 'workforce.html', icon: 'users' });
    }
    var attain = C.kpis(entityId, scen).attainment;
    if (attain < 1 - D.policy.reforecastTrigger) {
      out.push({ id: 'POL-RFC', severity: 'high', title: 'Revenue miss triggers a full reforecast',
        text: 'Forecast attainment is ' + C.pct(attain) + ' of plan. Policy requires a full reforecast below ' +
          C.pct(1 - D.policy.reforecastTrigger) + '.',
        metric: C.pct(attain), tag: 'Process', href: 'forecast.html', icon: 'repeat' });
    }
    var order = { high: 0, medium: 1, low: 2 };
    out.sort(function (a, b) { return order[a.severity] - order[b.severity]; });
    return out;
  };

  /* ============================================================= insights == */
  C.insights = function (entityId, scen) {
    var k = C.kpis(entityId, scen);
    var fc = k.views.forecast.totals, pl = k.views.plan.totals;
    var out = [], worst = null, best = null;
    D.segments.forEach(function (s) {
      var d = fc.bySeg[s.id] - pl.bySeg[s.id];
      var p = pl.bySeg[s.id] ? d / pl.bySeg[s.id] : 0;
      if (!worst || p < worst.pct) worst = { name: s.name, pct: p, diff: d };
      if (!best || p > best.pct) best = { name: s.name, pct: p, diff: d };
    });
    out.push({
      tone: k.attainment >= 1 ? 'green' : (k.attainment >= 0.97 ? 'amber' : 'red'), icon: 'target',
      title: 'FY26 revenue tracking at ' + C.pct(k.attainment) + ' of plan',
      text: 'The latest estimate lands FY26 revenue at ' + C.money(fc.revenue) + ' against a plan of ' +
        C.money(pl.revenue) + ' (' + C.signedMoney(fc.revenue - pl.revenue) + '). YTD actuals are ' +
        C.signedPct(k.revenueYtdPct) + ' versus plan and ' + C.signedPct(k.revenueYoy) + ' year on year.',
      metrics: [['FY26 outlook', C.money(fc.revenue)], ['Plan', C.money(pl.revenue)], ['YTD variance', C.signedPct(k.revenueYtdPct)]]
    });
    out.push({
      tone: best.pct >= 0 ? 'green' : 'red', icon: 'sparkles',
      title: best.name + ' is the strongest revenue line',
      text: best.name + ' is ' + C.signedPct(best.pct) + ' versus plan (' + C.signedMoney(best.diff) +
        ') on volume and net revenue retention. ' + worst.name + ' is the weakest at ' + C.signedPct(worst.pct) + '.',
      metrics: [['Strongest', best.name], ['Weakest', worst.name]]
    });
    out.push({
      tone: fc.gmPct >= D.policy.grossMarginFloor ? 'green' : 'amber', icon: 'percent',
      title: 'Gross margin ' + C.pct(fc.gmPct) + ' versus a ' + C.pct(D.policy.grossMarginFloor) + ' floor',
      text: 'Mix shift toward the Analytics Platform (18% cost of services) is offsetting advisory delivery cost inflation. ' +
        'YTD gross margin is ' + C.pct(k.gmYtd) + ' versus a plan of ' + C.pct(k.gmPlan) + '.',
      metrics: [['FY26 GM', C.pct(fc.gmPct)], ['YTD GM', C.pct(k.gmYtd)], ['Plan GM', C.pct(k.gmPlan)]]
    });
    var over = [];
    D.departments.forEach(function (d) {
      var dv = fc.byDept[d.id] - pl.byDept[d.id];
      if (pl.byDept[d.id] && dv / pl.byDept[d.id] > D.policy.varianceTolerance) over.push({ name: d.name, diff: dv, pct: dv / pl.byDept[d.id] });
    });
    out.push({
      tone: over.length ? 'amber' : 'green', icon: 'wallet',
      title: over.length ? over.length + ' departments forecast over budget' : 'All departments inside budget tolerance',
      text: over.length
        ? over.map(function (o) { return o.name + ' ' + C.signedMoney(o.diff) + ' (' + C.signedPct(o.pct) + ')'; }).join('; ') + '.'
        : 'Operating expense ratio is ' + C.pct(fc.opexPct) + ', inside the ' + C.pct(D.policy.opexRatioCeiling) + ' ceiling.',
      metrics: [['Opex ratio', C.pct(fc.opexPct)], ['FY26 opex', C.money(fc.opex)]]
    });
    out.push({
      tone: fc.ebitdaPct >= D.policy.ebitdaMarginFloor ? 'green' : 'red', icon: 'activity',
      title: 'EBITDA margin ' + C.pct(fc.ebitdaPct) + ' · net income ' + C.money(fc.net),
      text: 'Q4 carries the seasonal advisory peak. EBITDA is forecast at ' + C.money(fc.ebitda) +
        ' for the year with a net margin of ' + C.pct(fc.netPct) + '.',
      metrics: [['FY26 EBITDA', C.money(fc.ebitda)], ['Net margin', C.pct(fc.netPct)], ['Q4 revenue', C.money(fc.quarters[3].revenue)]]
    });
    return out;
  };

  /* ========================================================== board report = */
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }

  C.boardReport = function (entityId, scen) {
    var k = C.kpis(entityId, scen);
    var fc = k.views.forecast.totals, pl = k.views.plan.totals;
    var ent = C.entity(entityId || 'all');
    var al = C.alerts(entityId, scen);
    var L = [];
    L.push('FPA AI — FP&A PLANNING STUDIO');
    L.push(D.org.name.toUpperCase() + ' · ' + ent.name.toUpperCase());
    L.push('Board FP&A summary · generated ' + D.todayLong);
    L.push('');
    L.push('1. HEADLINE');
    L.push('   FY26 revenue outlook    ' + C.moneyFull(fc.revenue) + '   (' + C.pct(k.attainment) + ' of plan)');
    L.push('   Plan                    ' + C.moneyFull(pl.revenue));
    L.push('   YTD actual vs plan      ' + C.signedMoney(k.revenueYtdVar) + '   (' + C.signedPct(k.revenueYtdPct) + ')');
    L.push('   YTD growth vs FY25      ' + C.signedPct(k.revenueYoy));
    L.push('');
    L.push('2. PROFITABILITY');
    L.push('   Gross margin            ' + C.pct(fc.gmPct) + '    (policy floor ' + C.pct(D.policy.grossMarginFloor) + ')');
    L.push('   Operating expense ratio ' + C.pct(fc.opexPct) + '    (policy ceiling ' + C.pct(D.policy.opexRatioCeiling) + ')');
    L.push('   EBITDA                  ' + C.moneyFull(fc.ebitda) + '   (' + C.pct(fc.ebitdaPct) + ')');
    L.push('   Net income              ' + C.moneyFull(fc.net) + '   (' + C.pct(fc.netPct) + ')');
    L.push('');
    L.push('3. REVENUE BY STREAM (FY26 outlook vs plan)');
    D.segments.forEach(function (s) {
      var d = fc.bySeg[s.id] - pl.bySeg[s.id];
      L.push('   ' + pad(s.name, 24) + pad(C.moneyFull(fc.bySeg[s.id]), 18) +
        pad(C.signedMoney(d), 14) + C.signedPct(pl.bySeg[s.id] ? d / pl.bySeg[s.id] : 0));
    });
    L.push('');
    L.push('4. QUARTERLY SHAPE');
    fc.quarters.forEach(function (q) {
      L.push('   ' + pad(q.label, 12) + pad(C.moneyFull(q.revenue), 18) +
        'EBITDA ' + pad(C.moneyFull(q.ebitda), 16) + pad(C.pct(q.ebitdaPct), 8) + '[' + q.state + ']');
    });
    L.push('');
    L.push('5. WORKFORCE');
    L.push('   Closing headcount       ' + C.num(k.headcount) + '   (plan ' + C.num(k.headcountPlan) + ', cap ' + C.num(D.policy.headcountCap) + ')');
    L.push('   Revenue per FTE         ' + C.moneyFull(fc.revPerFte));
    L.push('');
    L.push('6. RISKS AND ACTIONS');
    if (!al.length) L.push('   No open items outside policy tolerance.');
    al.slice(0, 6).forEach(function (a, i) {
      L.push('   ' + (i + 1) + '. [' + a.severity.toUpperCase() + '] ' + a.title);
      L.push('      ' + a.text);
    });
    L.push('');
    L.push('ASSUMPTIONS & LIMITATIONS');
    L.push('   ' + D.org.name + ' is a US-based entity. Deterministic sample model only —');
    L.push('   no ERP, HRIS, bank or LLM connection. Not financial advice.');
    return L.join('\n');
  };

  return C;
})();









