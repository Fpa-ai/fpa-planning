/* ============================================================================
   FPA AI — FP&A Planning Studio · sample dataset
   Company: SAPBDC Consulting LLC — a US-based entity (Delaware).
   All amounts in USD. Fully deterministic: identical numbers on every load,
   derived from a stable string hash rather than Math.random().
   ========================================================================== */
window.FPD = (function () {
  'use strict';

  /* stable 0..1 pseudo-random from any string key */
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967296;
  }
  function rand(key) { return hash(key); }
  function signed(key, spread) { return (rand(key) - 0.5) * 2 * spread; }

  var D = {};
  D.hash = hash; D.rand = rand; D.signed = signed;

  /* ------------------------------------------------------------ calendar -- */
  D.months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  D.monthsLong = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  D.quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
  D.fy = 2026;
  D.today = new Date(2026, 10, 5);
  D.todayLong = '5 November 2026';
  /* Months 0..8 (Jan..Sep) are closed actuals; 9 (Oct) in-flight; 10-11 forecast. */
  D.closedThrough = 8;
  D.currentMonth = 9;

  /* ------------------------------------------------------------- org info -- */
  D.org = {
    name: 'SAPBDC Consulting LLC',
    legalName: 'SAPBDC Consulting LLC',
    entityType: 'US-based entity · Delaware limited liability company',
    hq: 'Wilmington, Delaware · United States',
    reportingCurrency: 'USD',
    fiscalYear: 'FY2026 (calendar year, Jan–Dec)',
    taxRate: 0.24,
    planningCadence: 'Rolling 6-quarter forecast · reforecast at L1 / L4 / L8 / L13',
    boardPack: 'Audit & Risk Committee · monthly'
  };

  /* ------------------------------------------------------------- entities -- */
  D.entities = [
    { id: 'all', code: 'GROUP', name: 'Group consolidated', short: 'Group', weight: 1.00, ccy: 'USD', region: 'Global' },
    { id: 'us', code: 'SBC-US', name: 'SAPBDC Consulting LLC (US HQ)', short: 'United States', weight: 0.52, ccy: 'USD', region: 'North America' },
    { id: 'ca', code: 'SBC-CA', name: 'SAPBDC Consulting Canada Ltd.', short: 'Canada', weight: 0.09, ccy: 'CAD', region: 'North America' },
    { id: 'uk', code: 'SBC-UK', name: 'SAPBDC Consulting UK Ltd.', short: 'United Kingdom', weight: 0.14, ccy: 'GBP', region: 'EMEA' },
    { id: 'in', code: 'SBC-IN', name: 'SAPBDC Consulting India Pvt Ltd.', short: 'India', weight: 0.17, ccy: 'INR', region: 'APAC' },
    { id: 'ae', code: 'SBC-AE', name: 'SAPBDC Consulting Middle East FZE', short: 'Middle East', weight: 0.08, ccy: 'AED', region: 'EMEA' }
  ];
  D.fx = { USD: 1, CAD: 1.36, GBP: 0.79, INR: 83.4, AED: 3.67 };

  /* ------------------------------------------------------------ segments --
     Each revenue stream is modelled from explicit volume x price drivers so
     the budget builder, variance PVM analysis and scenario lab all agree.   */
  D.segments = [
    {
      id: 'adv', name: 'Advisory Services', short: 'Advisory', hex: '#38BDF8',
      model: 'Time & materials + fixed fee engagements', share: 0.46, cogsPct: 0.58,
      season: [0.86, 0.90, 1.02, 1.00, 1.04, 1.06, 0.94, 0.92, 1.08, 1.10, 1.06, 1.12],
      drivers: { label: 'Billable FTE x utilisation x rate', billableFte: 300, utilisation: 0.76, ratePerHour: 182, hoursPerMonth: 152 },
      pvm: { price: 0.031, volume: 0.052, mix: -0.014 }
    },
    {
      id: 'mfd', name: 'Managed FP&A', short: 'Managed FP&A', hex: '#A78BFA',
      model: 'Monthly subscription retainer contracts', share: 0.27, cogsPct: 0.44,
      season: [0.98, 0.99, 1.00, 1.00, 1.01, 1.01, 1.02, 1.02, 1.03, 1.03, 1.04, 1.04],
      drivers: { label: 'Active contracts x ARPU', contracts: 184, arpu: 22800, monthlyChurn: 0.006, netRetention: 1.05 },
      pvm: { price: 0.018, volume: 0.041, mix: 0.006 }
    },
    {
      id: 'plat', name: 'Analytics Platform', short: 'Platform', hex: '#34D399',
      model: 'SaaS seat subscription (self-serve + enterprise)', share: 0.19, cogsPct: 0.18,
      season: [0.97, 0.98, 1.00, 1.01, 1.02, 1.03, 1.03, 1.04, 1.05, 1.06, 1.07, 1.08],
      drivers: { label: 'Paid seats x price per seat', seats: 9420, pricePerSeat: 310, netRetention: 1.12, monthlyChurn: 0.011 },
      pvm: { price: 0.009, volume: 0.063, mix: 0.011 }
    },
    {
      id: 'trn', name: 'Training & Enablement', short: 'Training', hex: '#FBBF24',
      model: 'Per-seat certification licensing', share: 0.08, cogsPct: 0.35,
      season: [0.80, 0.88, 1.06, 1.04, 1.02, 0.96, 0.86, 0.90, 1.12, 1.16, 1.10, 0.94],
      drivers: { label: 'Enrolled seats x price per seat', seats: 5240, pricePerSeat: 240, netRetention: 0.98, monthlyChurn: 0.019 },
      pvm: { price: -0.012, volume: 0.024, mix: -0.008 }
    }
  ];

  /* ---------------------------------------------------- cost of services -- */
  D.cogsLines = [
    { id: 'labour', name: 'Delivery labour', share: 0.71, note: '516 delivery FTE across advisory, managed services and platform operations' },
    { id: 'subcon', name: 'Subcontractors & partners', share: 0.19, note: 'Boutique partners and offshore augmentation' },
    { id: 'hosting', name: 'Platform hosting & licences', share: 0.10, note: 'Cloud infrastructure, third-party data and tooling' }
  ];

  /* ------------------------------------------------- operating expense ---- */
  D.departments = [
    { id: 'sales', name: 'Sales & Marketing', short: 'Sales & Mktg', share: 0.245, head: 118, leader: 'D. Okonjo', icon: 'megaphone', note: 'Demand generation, AE pod, field marketing, partner channel' },
    { id: 'prod', name: 'Product & Engineering', short: 'Product & Eng', share: 0.260, head: 142, leader: 'R. Vasquez', icon: 'cpu', note: 'Analytics Platform roadmap, data engineering, QA, SRE' },
    { id: 'fin', name: 'Finance, Legal & FP&A', short: 'Finance & Legal', share: 0.120, head: 46, leader: 'M. Caldwell', icon: 'scale', note: 'Group FP&A, controllership, treasury, legal, internal audit' },
    { id: 'people', name: 'People & Culture', short: 'People & Culture', share: 0.080, head: 26, leader: 'A. Bergström', icon: 'users', note: 'Talent acquisition, L&D, total rewards, DEI' },
    { id: 'it', name: 'IT & Infrastructure', short: 'IT & Infra', share: 0.110, head: 34, leader: 'S. Iyer', icon: 'server', note: 'Endpoints, identity, security operations, service desk' },
    { id: 'gna', name: 'Corporate & G&A', short: 'Corporate G&A', share: 0.185, head: 44, leader: 'J. Whitfield', icon: 'building-2', note: 'Executive office, investor relations, facilities, insurance' }
  ];
  D.deliveryHead = 530;   /* advisory billable + non-billable, managed services, platform ops */

  /* --------------------------------------------- P&L statement structure -- */
  D.plStructure = [
    { type: 'group', label: 'Revenue' },
    { type: 'segments', indent: true },
    { type: 'total', id: 'revenue', label: 'Total revenue' },
    { type: 'group', label: 'Cost of services' },
    { type: 'cogs', indent: true },
    { type: 'total', id: 'cogs', label: 'Total cost of services' },
    { type: 'subtotal', id: 'gross', label: 'Gross profit' },
    { type: 'ratio', id: 'gmPct', label: 'Gross margin %' },
    { type: 'group', label: 'Operating expenses' },
    { type: 'opex', indent: true },
    { type: 'total', id: 'opex', label: 'Total operating expenses' },
    { type: 'ratio', id: 'opexPct', label: 'Operating expense ratio' },
    { type: 'subtotal', id: 'ebitda', label: 'EBITDA' },
    { type: 'ratio', id: 'ebitdaPct', label: 'EBITDA margin %' },
    { type: 'line', id: 'da', label: 'Depreciation & amortisation' },
    { type: 'subtotal', id: 'ebit', label: 'EBIT' },
    { type: 'line', id: 'interest', label: 'Net interest expense' },
    { type: 'subtotal', id: 'pbt', label: 'Profit before tax' },
    { type: 'line', id: 'tax', label: 'Tax provision @ 24%' },
    { type: 'total', id: 'net', label: 'Net income' },
    { type: 'ratio', id: 'netPct', label: 'Net margin %' }
  ];

  /* ------------------------------------------------- forecast checkpoints -- */
  D.checkpoints = [
    { id: 'L1', label: 'L1 · Latest estimate', lag: 1, accuracy: 96.4, locked: false, note: 'Submitted 5 business days after month close' },
    { id: 'L4', label: 'L4 · Quarterly reforecast', lag: 4, accuracy: 93.1, locked: true, note: 'Board-approved quarterly reforecast' },
    { id: 'L8', label: 'L8 · Mid-year outlook', lag: 8, accuracy: 88.7, locked: true, note: 'Half-year re-baseline against budget' },
    { id: 'L13', label: 'L13 · Budget', lag: 13, accuracy: 82.3, locked: true, note: 'Annual budget set in Nov of the prior year' }
  ];

  /* ------------------------------------------------------ scenario presets -- */
  D.scenarioPresets = {
    base: { id: 'base', name: 'Base plan', revGrowth: 0.0, priceDelta: 0.0, cogsInflation: 0.0, headcountDelta: 0, churnDelta: 0.0, fxImpact: 0.0, note: 'Board-approved FY26 plan' },
    upside: { id: 'upside', name: 'Upside', revGrowth: 0.055, priceDelta: 0.012, cogsInflation: 0.008, headcountDelta: 24, churnDelta: -0.002, fxImpact: 0.006, note: 'Platform land-and-expand beats, advisory rate uplift holds' },
    downside: { id: 'downside', name: 'Downside', revGrowth: -0.062, priceDelta: -0.018, cogsInflation: 0.021, headcountDelta: -18, churnDelta: 0.004, fxImpact: -0.011, note: 'Discretionary advisory spend slows, seat churn rises' },
    stress: { id: 'stress', name: 'Severe stress', revGrowth: -0.135, priceDelta: -0.034, cogsInflation: 0.038, headcountDelta: -64, churnDelta: 0.009, fxImpact: -0.022, note: 'Recessionary case tested for the liquidity committee' }
  };

  /* --------------------------------------------------------- workforce ----- */
  D.roles = [
    { id: 'partner', name: 'Partner / Managing Director', band: 'L8', base: 268000, bonus: 0.38, benefits: 0.13, head: 22, attrition: 0.05 },
    { id: 'director', name: 'Director', band: 'L7', base: 164000, bonus: 0.24, benefits: 0.15, head: 54, attrition: 0.08 },
    { id: 'manager', name: 'Senior Manager / Manager', band: 'L6', base: 112000, bonus: 0.15, benefits: 0.16, head: 124, attrition: 0.11 },
    { id: 'lead', name: 'Consultant / Team Lead', band: 'L5', base: 78000, bonus: 0.10, benefits: 0.17, head: 268, attrition: 0.15 },
    { id: 'analyst', name: 'Analyst / Associate', band: 'L4', base: 54000, bonus: 0.08, benefits: 0.18, head: 268, attrition: 0.21 },
    { id: 'eng', name: 'Engineering (Platform)', band: 'L5-L7', base: 118000, bonus: 0.13, benefits: 0.16, head: 128, attrition: 0.13 },
    { id: 'gna', name: 'Corporate & Support', band: 'L4-L6', base: 74000, bonus: 0.10, benefits: 0.19, head: 76, attrition: 0.10 }
  ];
  D.hiringPlan = [
    { id: 'H-01', dept: 'prod', role: 'eng', reqs: 22, filled: 15, status: 'Open', priority: 'Critical', month: 3, note: 'Data engineering pod for Platform v4' },
    { id: 'H-02', dept: 'sales', role: 'manager', reqs: 14, filled: 9, status: 'Open', priority: 'High', month: 5, note: 'Enterprise AE pod, US East + EMEA' },
    { id: 'H-03', dept: 'fin', role: 'manager', reqs: 6, filled: 6, status: 'Complete', priority: 'Medium', month: 2, note: 'Controllership and FP&A analysts' },
    { id: 'H-04', dept: 'it', role: 'lead', reqs: 8, filled: 3, status: 'Open', priority: 'High', month: 6, note: 'Security operations coverage 24x7' },
    { id: 'H-05', dept: 'people', role: 'lead', reqs: 5, filled: 2, status: 'Open', priority: 'Medium', month: 7, note: 'Technical recruiting surge capacity' },
    { id: 'H-06', dept: 'gna', role: 'analyst', reqs: 9, filled: 4, status: 'On hold', priority: 'Low', month: 9, note: 'Facilities and IR support — paused in the downside case' }
  ];

  /* ------------------------------------------------------------- policy ---- */
  D.policy = {
    grossMarginFloor: 0.53,
    ebitdaMarginFloor: 0.14,
    opexRatioCeiling: 0.40,
    varianceTolerance: 0.035,
    headcountCap: 1000,
    reforecastTrigger: 0.05,
    budgetLockDate: '2025-11-28'
  };

  /* ---------------------------------------------------------- benchmarks --- */
  D.benchmarks = [
    { metric: 'Gross margin', unit: '%', median: 46.2, topQuartile: 56.8, ours: 55.9, better: 'high', source: 'Peer set: 24 US professional-services + SaaS groups, $120M-$400M revenue' },
    { metric: 'EBITDA margin', unit: '%', median: 12.4, topQuartile: 19.6, ours: 16.3, better: 'high', source: 'Peer-set median vs top-quartile performance' },
    { metric: 'Revenue per FTE', unit: '$k', median: 148, topQuartile: 196, ours: 156, better: 'high', source: 'Total revenue / average FTE' },
    { metric: 'S&M as % of revenue', unit: '%', median: 13.8, topQuartile: 10.2, ours: 11.1, better: 'low', source: 'Lower is better' },
    { metric: 'Forecast accuracy', unit: '%', median: 84.0, topQuartile: 94.5, ours: 93.1, better: 'high', source: 'MAPE-based accuracy at the L4 checkpoint' },
    { metric: 'Budget cycle length', unit: 'wks', median: 14, topQuartile: 7, ours: 9, better: 'low', source: 'Kickoff to board approval' }
  ];

  /* -------------------------------------------------------- insight copy --- */
  D.copilotPrompts = [
    'How are we tracking against the FY26 budget?',
    'Explain the Q3 revenue variance',
    'What is driving the gross margin movement?',
    'Which departments are over budget?',
    'Show the EBITDA outlook for Q4',
    'Compare upside and downside scenarios',
    'What is the headcount plan and cost impact?',
    'Prepare the board FP&A summary'
  ];

  D.disclaimer = 'SAPBDC Consulting LLC is a US-based entity. Figures shown are illustrative sample data generated in your browser — no ERP, HRIS, bank or AI service is connected and no money can move.';

  return D;
})();



