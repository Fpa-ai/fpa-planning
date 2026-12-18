/* ============================================================================
   FPA AI — FP&A Planning Studio · chart layer
   Chart.js 4 wrappers themed from the active CSS custom properties so charts
   follow the light/dark toggle. Every chart is registered so re-renders can
   destroy and rebuild cleanly.
   ========================================================================== */
window.FPCharts = (function () {
  'use strict';
  var X = {};
  var registry = {};

  function css(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }
  X.theme = function () {
    return {
      text: css('--text', '#E8EFFB'),
      text2: css('--text-2', '#A8BAD6'),
      muted: css('--muted', '#6E82A3'),
      faint: css('--faint', '#4E617F'),
      line: css('--line', '#1D2B45'),
      lineSoft: css('--line-soft', '#1A2740'),
      panel: css('--panel', '#0E1729'),
      cyan: css('--cyan', '#38BDF8'),
      violet: css('--violet', '#A78BFA'),
      green: css('--green', '#34D399'),
      amber: css('--amber', '#FBBF24'),
      red: css('--red', '#FB7185'),
      blue: css('--blue', '#60A5FA'),
      teal: css('--teal', '#2DD4BF')
    };
  };
  X.palette = function () {
    var t = X.theme();
    return [t.cyan, t.violet, t.green, t.amber, t.blue, t.teal, t.red];
  };

  function alpha(hex, a) {
    var h = String(hex).replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length !== 6 || /[^0-9a-f]/i.test(h)) return hex;
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  X.alpha = alpha;

  X.destroy = function (id) {
    if (registry[id]) { try { registry[id].destroy(); } catch (e) { /* already gone */ } delete registry[id]; }
    if (window.Chart) { var ex = window.Chart.getChart(id); if (ex) { try { ex.destroy(); } catch (e) { /* noop */ } } }
  };
  X.destroyAll = function () { Object.keys(registry).forEach(X.destroy); };

  function base(id) {
    var el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el || !window.Chart) return null;
    var key = typeof id === 'string' ? id : (el.id || 'c' + Math.random());
    X.destroy(key);
    return { el: el, key: key };
  }
  function store(key, chart) { registry[key] = chart; return chart; }

  function common(t, opts) {
    opts = opts || {};
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: opts.animation === false ? 0 : 520, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: Object.assign({
        legend: opts.legend === false ? { display: false } : {
          display: true, position: opts.legendPosition || 'top', align: 'end',
          labels: { color: t.muted, boxWidth: 9, boxHeight: 9, usePointStyle: true, pointStyle: 'rectRounded', padding: 12, font: { size: 10.5, family: 'Inter' } }
        },
        tooltip: {
          backgroundColor: t.panel, borderColor: t.line, borderWidth: 1,
          titleColor: t.text, bodyColor: t.text2, padding: 10, cornerRadius: 9,
          titleFont: { size: 11.5, weight: '700', family: 'Inter' },
          bodyFont: { size: 11.5, family: 'IBM Plex Mono' },
          displayColors: true, boxWidth: 8, boxHeight: 8, usePointStyle: true,
          callbacks: opts.tooltipCallbacks || {}
        }
      }, opts.plugins || {}),
      scales: opts.scales || {}
    };
  }

  function axes(t, o) {
    o = o || {};
    var out = {
      x: Object.assign({
        grid: { display: false, drawBorder: false },
        ticks: { color: t.faint, font: { size: 10, family: 'Inter' }, maxRotation: 0, autoSkipPadding: 12 },
        border: { display: false }
      }, o.x || {}),
      y: Object.assign({
        grid: { color: alpha(t.line, .55), drawBorder: false, drawTicks: false },
        ticks: { color: t.faint, font: { size: 10, family: 'IBM Plex Mono' }, padding: 8, callback: o.yTick || undefined },
        border: { display: false }
      }, o.y || {})
    };
    if (o.y1) out.y1 = Object.assign({
      position: 'right', grid: { display: false, drawBorder: false },
      ticks: { color: t.faint, font: { size: 10, family: 'IBM Plex Mono' }, padding: 6, callback: o.y1Tick || undefined },
      border: { display: false }
    }, o.y1);
    return out;
  }
  X.axes = axes;

  /* ------------------------------------------------------------------ line -- */
  X.line = function (id, cfg) {
    var b = base(id); if (!b) return null;
    var t = X.theme();
    var datasets = cfg.datasets.map(function (d) {
      return {
        label: d.label, data: d.data,
        borderColor: d.color || t.cyan,
        backgroundColor: d.fill ? alpha(d.color || t.cyan, .16) : 'transparent',
        fill: d.fill ? 'origin' : false,
        borderWidth: d.width || 2,
        borderDash: d.dash || [],
        pointRadius: d.points === false ? 0 : (d.pointRadius || 0),
        pointHoverRadius: 4,
        pointBackgroundColor: d.color || t.cyan,
        pointBorderColor: t.panel, pointBorderWidth: 2,
        tension: d.tension === undefined ? 0.34 : d.tension,
        yAxisID: d.axis || 'y',
        spanGaps: true,
        order: d.order || 2
      };
    });
    return store(b.key, new Chart(b.el, {
      type: 'line', data: { labels: cfg.labels, datasets: datasets },
      options: common(t, {
        legend: cfg.legend, legendPosition: cfg.legendPosition,
        tooltipCallbacks: cfg.tooltipCallbacks,
        scales: axes(t, { x: cfg.x, y: cfg.y, y1: cfg.y1, yTick: cfg.yTick, y1Tick: cfg.y1Tick })
      })
    }));
  };

  /* ------------------------------------------------------------------- bar -- */
  X.bar = function (id, cfg) {
    var b = base(id); if (!b) return null;
    var t = X.theme();
    var datasets = cfg.datasets.map(function (d) {
      return {
        label: d.label, data: d.data,
        backgroundColor: Array.isArray(d.colors) ? d.colors : alpha(d.color || t.cyan, d.solid ? .92 : .72),
        hoverBackgroundColor: Array.isArray(d.colors) ? d.colors : (d.color || t.cyan),
        borderColor: Array.isArray(d.colors) ? 'transparent' : (d.color || t.cyan),
        borderWidth: Array.isArray(d.colors) ? 0 : 1,
        borderRadius: d.radius === undefined ? 5 : d.radius,
        borderSkipped: false,
        stack: d.stack, yAxisID: d.axis || 'y', type: d.type || 'bar',
        barPercentage: d.barPercentage || 0.72, categoryPercentage: d.categoryPercentage || 0.78,
        order: d.order || 2
      };
    });
    return store(b.key, new Chart(b.el, {
      type: 'bar', data: { labels: cfg.labels, datasets: datasets },
      options: common(t, {
        legend: cfg.legend, legendPosition: cfg.legendPosition,
        tooltipCallbacks: cfg.tooltipCallbacks,
        scales: axes(t, {
          x: Object.assign({ stacked: !!cfg.stacked }, cfg.x || {}),
          y: Object.assign({ stacked: !!cfg.stacked }, cfg.y || {}),
          y1: cfg.y1, yTick: cfg.yTick, y1Tick: cfg.y1Tick
        })
      })
    }));
  };
  X.stackedBar = function (id, cfg) { return X.bar(id, Object.assign({ stacked: true }, cfg)); };

  /* --------------------------------------------------------------- doughnut -- */
  X.doughnut = function (id, cfg) {
    var b = base(id); if (!b) return null;
    var t = X.theme();
    return store(b.key, new Chart(b.el, {
      type: 'doughnut',
      data: {
        labels: cfg.labels,
        datasets: [{
          data: cfg.data,
          backgroundColor: cfg.colors || X.palette(),
          borderColor: t.panel, borderWidth: 2.5, hoverOffset: 8, spacing: 1
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: cfg.cutout || '66%',
        animation: { duration: 560, easing: 'easeOutQuart' },
        plugins: {
          legend: cfg.legend === false ? { display: false } : {
            display: true, position: cfg.legendPosition || 'right',
            labels: { color: t.muted, boxWidth: 9, boxHeight: 9, usePointStyle: true, pointStyle: 'rectRounded', padding: 11, font: { size: 10.5, family: 'Inter' } }
          },
          tooltip: {
            backgroundColor: t.panel, borderColor: t.line, borderWidth: 1, titleColor: t.text, bodyColor: t.text2,
            padding: 10, cornerRadius: 9, bodyFont: { family: 'IBM Plex Mono', size: 11.5 },
            callbacks: cfg.tooltipCallbacks || {}
          }
        }
      }
    }));
  };

  /* ----------------------------------------------------------------- radar -- */
  X.radar = function (id, cfg) {
    var b = base(id); if (!b) return null;
    var t = X.theme();
    return store(b.key, new Chart(b.el, {
      type: 'radar',
      data: {
        labels: cfg.labels,
        datasets: cfg.datasets.map(function (d) {
          return {
            label: d.label, data: d.data,
            borderColor: d.color || t.cyan, backgroundColor: alpha(d.color || t.cyan, .16),
            borderWidth: 2, pointRadius: 2.5, pointBackgroundColor: d.color || t.cyan,
            pointBorderColor: t.panel, pointBorderWidth: 1.5
          };
        })
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        animation: { duration: 520 },
        plugins: {
          legend: { display: cfg.legend !== false, position: 'top', align: 'end',
            labels: { color: t.muted, boxWidth: 9, boxHeight: 9, usePointStyle: true, padding: 12, font: { size: 10.5, family: 'Inter' } } },
          tooltip: { backgroundColor: t.panel, borderColor: t.line, borderWidth: 1, titleColor: t.text, bodyColor: t.text2, padding: 10, cornerRadius: 9 }
        },
        scales: {
          r: {
            angleLines: { color: alpha(t.line, .7) }, grid: { color: alpha(t.line, .7) },
            pointLabels: { color: t.muted, font: { size: 10, family: 'Inter' } },
            ticks: { display: false, backdropColor: 'transparent' },
            suggestedMin: cfg.min === undefined ? 0 : cfg.min,
            suggestedMax: cfg.max === undefined ? undefined : cfg.max
          }
        }
      }
    }));
  };

  /* --------------------------------------------------------------- spark --- */
  X.spark = function (id, data, color, opts) {
    var b = base(id); if (!b) return null;
    var t = X.theme();
    var c = color || t.cyan;
    return store(b.key, new Chart(b.el, {
      type: 'line',
      data: {
        labels: (opts && opts.labels) || data.map(function (_, i) { return i; }),
        datasets: [{
          data: data, borderColor: c, borderWidth: 1.8,
          backgroundColor: alpha(c, .18), fill: 'origin',
          pointRadius: 0, pointHoverRadius: 3, tension: .38, spanGaps: true
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 420 },
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: { x: { display: false }, y: { display: false } },
        elements: { line: { capBezierPoints: true } }
      }
    }));
  };

  /* --------------------------------------------- waterfall / bridge chart --
     Uses floating bars ([from,to]) so deltas stack visually from a base.    */
  X.waterfall = function (id, cfg) {
    var b = base(id); if (!b) return null;
    var t = X.theme();
    var run = 0, spans = [], colors = [];
    cfg.steps.forEach(function (s) {
      if (s.kind === 'base' || s.kind === 'end') {
        spans.push([0, s.value]);
        colors.push(s.kind === 'base' ? alpha(t.cyan, .85) : alpha(t.violet, .85));
        run = s.value;
      } else {
        var from = run, to = run + s.value;
        spans.push([Math.min(from, to), Math.max(from, to)]);
        colors.push(s.value >= 0 ? alpha(t.green, .85) : alpha(t.red, .85));
        run = to;
      }
    });
    return store(b.key, new Chart(b.el, {
      type: 'bar',
      data: {
        labels: cfg.steps.map(function (s) { return s.label; }),
        datasets: [{
          label: cfg.label || 'Value', data: spans,
          backgroundColor: colors, hoverBackgroundColor: colors,
          borderColor: 'transparent', borderWidth: 0,
          borderRadius: 4, borderSkipped: false, barPercentage: .68
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        animation: { duration: 560, easing: 'easeOutQuart' },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: t.panel, borderColor: t.line, borderWidth: 1,
            titleColor: t.text, bodyColor: t.text2, padding: 10, cornerRadius: 9,
            bodyFont: { family: 'IBM Plex Mono', size: 11.5 },
            callbacks: {
              label: function (ctx) {
                var s = cfg.steps[ctx.dataIndex];
                if (s.kind === 'base' || s.kind === 'end') return ' ' + (cfg.format ? cfg.format(s.value) : s.value);
                return ' ' + (s.value >= 0 ? '+' : '-') + (cfg.format ? cfg.format(Math.abs(s.value)) : Math.abs(s.value));
              }
            }
          }
        },
        scales: axes(t, {
          x: { ticks: { color: t.faint, font: { size: 9.6, family: 'Inter' }, maxRotation: 32, minRotation: 0, autoSkip: false } },
          y: { ticks: { color: t.faint, font: { size: 10, family: 'IBM Plex Mono' }, padding: 8, callback: cfg.yTick || undefined } }
        })
      }
    }));
  };

  /* ------------------------------------------------------------- bubble ---- */
  X.bubble = function (id, cfg) {
    var b = base(id); if (!b) return null;
    var t = X.theme();
    return store(b.key, new Chart(b.el, {
      type: 'bubble',
      data: {
        datasets: cfg.datasets.map(function (d) {
          return {
            label: d.label, data: d.data,
            backgroundColor: alpha(d.color || t.cyan, .45),
            borderColor: d.color || t.cyan, borderWidth: 1.6
          };
        })
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 520 },
        plugins: {
          legend: { display: cfg.legend !== false, position: 'top', align: 'end',
            labels: { color: t.muted, boxWidth: 9, boxHeight: 9, usePointStyle: true, padding: 12, font: { size: 10.5, family: 'Inter' } } },
          tooltip: {
            backgroundColor: t.panel, borderColor: t.line, borderWidth: 1, titleColor: t.text, bodyColor: t.text2,
            padding: 10, cornerRadius: 9, callbacks: cfg.tooltipCallbacks || {}
          }
        },
        scales: {
          x: Object.assign({ grid: { color: alpha(t.line, .55), drawBorder: false }, border: { display: false },
            ticks: { color: t.faint, font: { size: 10, family: 'IBM Plex Mono' } } }, cfg.x || {}),
          y: Object.assign({ grid: { color: alpha(t.line, .55), drawBorder: false }, border: { display: false },
            ticks: { color: t.faint, font: { size: 10, family: 'IBM Plex Mono' } } }, cfg.y || {})
        }
      }
    }));
  };

  return X;
})();


