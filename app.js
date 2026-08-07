/* ==========================================================================
   Diamond Finder Dashboard — Application Logic
   Vanilla JS. No external dependencies (charts are hand-built SVG).
   ========================================================================== */

(function () {
  'use strict';

  /* ---------------------------------------------------------------------
     0. Reference data / scoring tables
     --------------------------------------------------------------------- */
  const COLOR_GRADES   = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];               // best -> worst
  const CLARITY_GRADES = ['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2']; // best -> worst
  const CUT_ORDER       = ['Good', 'Very Good', 'Ideal', 'Astor Ideal'];
  const POLISH_ORDER    = ['Good', 'Very Good', 'Excellent'];
  const SYMMETRY_ORDER  = ['Good', 'Very Good', 'Excellent'];
  const FLUOR_ORDER     = ['None', 'Faint', 'Medium', 'Strong', 'Very Strong'];

  const CUT_SCORE = { 'Good': 2, 'Very Good': 4.5, 'Ideal': 6, 'Astor Ideal': 7 };

  const CLARITY_COLORS = {
    'FL':  '#1c1916', 'IF':  '#4a4438', 'VVS1': '#8a6423',
    'VVS2':'#a9782f', 'VS1': '#c9a227', 'VS2': '#d9bd6f',
    'SI1': '#bb8a4e', 'SI2': '#8c3d2e'
  };

  const SHAPE_ICONS = {
    Round:    '<circle cx="12" cy="12" r="9"/>',
    Princess: '<rect x="4" y="4" width="16" height="16"/>',
    Cushion:  '<rect x="4" y="4" width="16" height="16" rx="6" ry="6"/>',
    Emerald:  '<polygon points="7,5 17,5 20,8 20,16 17,19 7,19 4,16 4,8"/>',
    Oval:     '<ellipse cx="12" cy="12" rx="7" ry="9"/>',
    Pear:     '<path d="M12 2 C16 6 20 10 20 15 C20 19 16.5 22 12 22 C7.5 22 4 19 4 15 C4 10 8 6 12 2 Z"/>',
    Heart:    '<path d="M12 21s-7.5-4.6-7.5-10.6A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 7.5 4c0 6-7.5 10.6-7.5 10.6z"/>',
    Radiant:  '<polygon points="6,4 18,4 21,7 21,17 18,20 6,20 3,17 3,7"/>',
    Asscher:  '<polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8"/>',
    Marquise: '<path d="M12 2 C18 6 22 10.2 22 12 C22 13.8 18 18 12 22 C6 18 2 13.8 2 12 C2 10.2 6 6 12 2 Z"/>'
  };

  const SHAPES = Object.keys(SHAPE_ICONS);

  function arrMin(arr, fn) {
    let m = Infinity;
    for (let i = 0; i < arr.length; i++) { const v = fn(arr[i]); if (v < m) m = v; }
    return m;
  }
  function arrMax(arr, fn) {
    let m = -Infinity;
    for (let i = 0; i < arr.length; i++) { const v = fn(arr[i]); if (v > m) m = v; }
    return m;
  }

  /* ---------------------------------------------------------------------
     1. Derived fields on the dataset (quality / value scores)
     --------------------------------------------------------------------- */
  const DATA = DIAMOND_DATA.map(function (d, i) {
    const colorIdx   = COLOR_GRADES.indexOf(d.color);
    const clarityIdx = CLARITY_GRADES.indexOf(d.clarity);
    const colorScore   = 7 - colorIdx;
    const clarityScore = 7 - clarityIdx;
    const cutScore      = CUT_SCORE[d.cut] !== undefined ? CUT_SCORE[d.cut] : 4;
    const quality = (cutScore + colorScore + clarityScore) / 3;
    return Object.assign({}, d, {
      _id: i,
      colorIdx: colorIdx,
      clarityIdx: clarityIdx,
      ppc: d.price / d.carat,                 // price per carat
      quality: quality,                        // 0 - 7 (higher = better)
      value: (quality * d.carat) / d.price * 1000 // "bang for buck" score
    });
  });

  const GLOBAL = {
    priceMin: Math.floor(arrMin(DATA, function (d) { return d.price; }) / 50) * 50,
    priceMax: Math.ceil(arrMax(DATA, function (d) { return d.price; }) / 50) * 50,
    caratMin: Math.floor(arrMin(DATA, function (d) { return d.carat; }) * 10) / 10,
    caratMax: Math.ceil(arrMax(DATA, function (d) { return d.carat; }) * 10) / 10
  };

  /* ---------------------------------------------------------------------
     2. State
     --------------------------------------------------------------------- */
  const state = {
    priceMin: GLOBAL.priceMin,
    priceMax: 5000,                // sensible default budget ceiling
    caratMin: GLOBAL.caratMin,
    caratMax: GLOBAL.caratMax,
    shapes: new Set(),             // empty = all shapes
    cuts: new Set(),               // empty = all cuts
    colorMin: 0,
    colorMax: 7,
    clarityMin: 0,
    clarityMax: 7,
    polish: new Set(),
    symmetry: new Set(),
    fluor: new Set(),
    sort: 'value_desc',
    pageSize: 25,
    page: 1
  };

  /* ---------------------------------------------------------------------
     3. DOM refs
     --------------------------------------------------------------------- */
  const $ = function (id) { return document.getElementById(id); };
  const el = {
    hstatCount: $('hstatCount'),
    priceMin: $('priceMin'), priceMax: $('priceMax'),
    priceMinLabel: $('priceMinLabel'), priceMaxLabel: $('priceMaxLabel'),
    priceRangeFill: $('priceRangeFill'),
    budgetQuickpicks: $('budgetQuickpicks'),
    caratMin: $('caratMin'), caratMax: $('caratMax'),
    caratMinLabel: $('caratMinLabel'), caratMaxLabel: $('caratMaxLabel'),
    caratRangeFill: $('caratRangeFill'),
    shapeGrid: $('shapeGrid'),
    cutChips: $('cutChips'),
    colorMin: $('colorMin'), colorMax: $('colorMax'),
    colorMinLabel: $('colorMinLabel'), colorMaxLabel: $('colorMaxLabel'),
    colorRangeFill: $('colorRangeFill'),
    clarityMin: $('clarityMin'), clarityMax: $('clarityMax'),
    clarityMinLabel: $('clarityMinLabel'), clarityMaxLabel: $('clarityMaxLabel'),
    clarityRangeFill: $('clarityRangeFill'),
    advancedToggle: $('advancedToggle'),
    advancedBody: $('advancedBody'),
    polishChips: $('polishChips'),
    symmetryChips: $('symmetryChips'),
    fluorChips: $('fluorChips'),
    resetFilters: $('resetFilters'),
    sumMatches: $('sumMatches'), sumMatchesSub: $('sumMatchesSub'),
    sumAvgPrice: $('sumAvgPrice'), sumPriceRange: $('sumPriceRange'),
    sumPricePerCarat: $('sumPricePerCarat'),
    sumBestValue: $('sumBestValue'), sumBestValueSub: $('sumBestValueSub'),
    bestValueCard: $('bestValueCard'),
    scatterChart: $('scatterChart'),
    barChart: $('barChart'),
    sortSelect: $('sortSelect'),
    resultsBody: $('resultsBody'),
    loadMoreBtn: $('loadMoreBtn'),
    tableCountLabel: $('tableCountLabel'),
    modalOverlay: $('modalOverlay'),
    modalCard: $('modalCard')
  };

  /* ---------------------------------------------------------------------
     4. Formatting helpers
     --------------------------------------------------------------------- */
  function fmtMoney(n) {
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function fmtMoneyCompact(n) {
    if (n >= 1000) return '$' + (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'K';
    return '$' + Math.round(n);
  }
  function fmtCarat(n) {
    return n.toFixed(2) + ' ct';
  }

  /* ---------------------------------------------------------------------
     5. Build static filter UI (shape grid, chips)
     --------------------------------------------------------------------- */
  function buildShapeGrid() {
    el.shapeGrid.innerHTML = SHAPES.map(function (shape) {
      return '<button type="button" class="shape-btn" data-shape="' + shape + '">' +
        '<svg viewBox="0 0 24 24" fill="currentColor">' + SHAPE_ICONS[shape] + '</svg>' +
        '<span>' + shape + '</span></button>';
    }).join('');
    el.shapeGrid.querySelectorAll('.shape-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const shape = btn.getAttribute('data-shape');
        if (state.shapes.has(shape)) { state.shapes.delete(shape); btn.classList.remove('active'); }
        else { state.shapes.add(shape); btn.classList.add('active'); }
        state.page = 1;
        renderAll();
      });
    });
  }

  function buildChipRow(container, options, targetSet) {
    container.innerHTML = options.map(function (opt) {
      return '<button type="button" class="chip" data-val="' + opt + '">' + opt + '</button>';
    }).join('');
    container.querySelectorAll('.chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        const val = chip.getAttribute('data-val');
        if (targetSet.has(val)) { targetSet.delete(val); chip.classList.remove('active'); }
        else { targetSet.add(val); chip.classList.add('active'); }
        state.page = 1;
        renderAll();
      });
    });
  }

  /* ---------------------------------------------------------------------
     6. Dual-range slider setup
     --------------------------------------------------------------------- */
  function setupDualSlider(cfg) {
    const minInput = cfg.minInput, maxInput = cfg.maxInput;
    minInput.min = maxInput.min = cfg.min;
    minInput.max = maxInput.max = cfg.max;
    minInput.step = maxInput.step = cfg.step;
    minInput.value = cfg.startMin;
    maxInput.value = cfg.startMax;

    function update(fromUser) {
      let vMin = parseFloat(minInput.value);
      let vMax = parseFloat(maxInput.value);
      if (vMin > vMax) {
        if (fromUser === 'min') { vMax = vMin; maxInput.value = vMax; }
        else { vMin = vMax; minInput.value = vMin; }
      }
      const pctMin = ((vMin - cfg.min) / (cfg.max - cfg.min)) * 100;
      const pctMax = ((vMax - cfg.min) / (cfg.max - cfg.min)) * 100;
      cfg.fillEl.style.left = pctMin + '%';
      cfg.fillEl.style.width = (pctMax - pctMin) + '%';
      cfg.onChange(vMin, vMax);
    }

    minInput.addEventListener('input', function () { update('min'); });
    maxInput.addEventListener('input', function () { update('max'); });
    update();
    return update;
  }

  let priceSliderUpdate, caratSliderUpdate, colorSliderUpdate, claritySliderUpdate;

  function initSliders() {
    priceSliderUpdate = setupDualSlider({
      minInput: el.priceMin, maxInput: el.priceMax, fillEl: el.priceRangeFill,
      min: GLOBAL.priceMin, max: GLOBAL.priceMax, step: 50,
      startMin: state.priceMin, startMax: state.priceMax,
      onChange: function (vMin, vMax) {
        state.priceMin = vMin; state.priceMax = vMax;
        el.priceMinLabel.textContent = fmtMoney(vMin);
        el.priceMaxLabel.textContent = fmtMoney(vMax) + (vMax >= GLOBAL.priceMax ? '+' : '');
        markQuickpick();
        state.page = 1;
        renderAll();
      }
    });

    caratSliderUpdate = setupDualSlider({
      minInput: el.caratMin, maxInput: el.caratMax, fillEl: el.caratRangeFill,
      min: GLOBAL.caratMin, max: GLOBAL.caratMax, step: 0.05,
      startMin: state.caratMin, startMax: state.caratMax,
      onChange: function (vMin, vMax) {
        state.caratMin = vMin; state.caratMax = vMax;
        el.caratMinLabel.textContent = vMin.toFixed(2);
        el.caratMaxLabel.textContent = vMax.toFixed(2);
        state.page = 1;
        renderAll();
      }
    });

    colorSliderUpdate = setupDualSlider({
      minInput: el.colorMin, maxInput: el.colorMax, fillEl: el.colorRangeFill,
      min: 0, max: 7, step: 1,
      startMin: state.colorMin, startMax: state.colorMax,
      onChange: function (vMin, vMax) {
        state.colorMin = vMin; state.colorMax = vMax;
        el.colorMinLabel.textContent = COLOR_GRADES[vMin];
        el.colorMaxLabel.textContent = COLOR_GRADES[vMax];
        state.page = 1;
        renderAll();
      }
    });

    claritySliderUpdate = setupDualSlider({
      minInput: el.clarityMin, maxInput: el.clarityMax, fillEl: el.clarityRangeFill,
      min: 0, max: 7, step: 1,
      startMin: state.clarityMin, startMax: state.clarityMax,
      onChange: function (vMin, vMax) {
        state.clarityMin = vMin; state.clarityMax = vMax;
        el.clarityMinLabel.textContent = CLARITY_GRADES[vMin];
        el.clarityMaxLabel.textContent = CLARITY_GRADES[vMax];
        state.page = 1;
        renderAll();
      }
    });
  }

  function markQuickpick() {
    el.budgetQuickpicks.querySelectorAll('button').forEach(function (b) {
      b.classList.toggle('active', parseInt(b.getAttribute('data-max'), 10) === state.priceMax ||
        (b.getAttribute('data-max') === '999999999' && state.priceMax >= GLOBAL.priceMax));
    });
  }

  /* ---------------------------------------------------------------------
     7. Filtering
     --------------------------------------------------------------------- */
  function getFiltered() {
    return DATA.filter(function (d) {
      if (d.price < state.priceMin || d.price > state.priceMax) return false;
      if (d.carat < state.caratMin || d.carat > state.caratMax) return false;
      if (state.shapes.size && !state.shapes.has(d.shape)) return false;
      if (state.cuts.size && !state.cuts.has(d.cut)) return false;
      if (d.colorIdx < state.colorMin || d.colorIdx > state.colorMax) return false;
      if (d.clarityIdx < state.clarityMin || d.clarityIdx > state.clarityMax) return false;
      if (state.polish.size && !state.polish.has(d.polish)) return false;
      if (state.symmetry.size && !state.symmetry.has(d.symmetry)) return false;
      if (state.fluor.size && !state.fluor.has(d.fluor)) return false;
      return true;
    });
  }

  /* ---------------------------------------------------------------------
     8. Summary cards
     --------------------------------------------------------------------- */
  function renderSummary(filtered) {
    el.hstatCount.textContent = DATA.length.toLocaleString('en-US');
    el.sumMatches.textContent = filtered.length.toLocaleString('en-US');
    el.sumMatchesSub.textContent = 'of ' + DATA.length.toLocaleString('en-US') + ' diamonds';

    if (!filtered.length) {
      el.sumAvgPrice.textContent = '–';
      el.sumPriceRange.textContent = 'no matches';
      el.sumPricePerCarat.textContent = '–';
      el.sumBestValue.textContent = '–';
      el.sumBestValueSub.textContent = 'adjust your filters';
      el.bestValueCard.dataset.bestId = '';
      return;
    }

    let sumPrice = 0, sumPpc = 0, minP = Infinity, maxP = -Infinity, best = filtered[0];
    for (let i = 0; i < filtered.length; i++) {
      const d = filtered[i];
      sumPrice += d.price;
      sumPpc += d.ppc;
      if (d.price < minP) minP = d.price;
      if (d.price > maxP) maxP = d.price;
      if (d.value > best.value) best = d;
    }
    el.sumAvgPrice.textContent = fmtMoney(sumPrice / filtered.length);
    el.sumPriceRange.textContent = fmtMoneyCompact(minP) + ' – ' + fmtMoneyCompact(maxP);
    el.sumPricePerCarat.textContent = fmtMoney(sumPpc / filtered.length);
    el.sumBestValue.textContent = best.carat.toFixed(2) + 'ct ' + best.shape;
    el.sumBestValueSub.textContent = best.color + ' · ' + best.clarity + ' · ' + fmtMoney(best.price);
    el.bestValueCard.dataset.bestId = best._id;
  }

  /* ---------------------------------------------------------------------
     9. Charts (hand-built SVG, no external library)
     --------------------------------------------------------------------- */
  function niceTicks(min, max, count) {
    const range = max - min || 1;
    const rawStep = range / count;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    let step;
    if (norm < 1.5) step = 1 * mag;
    else if (norm < 3) step = 2 * mag;
    else if (norm < 7) step = 5 * mag;
    else step = 10 * mag;
    const ticks = [];
    let t = Math.ceil(min / step) * step;
    while (t <= max + 1e-9) { ticks.push(t); t += step; }
    return ticks;
  }

  function renderScatter(filtered) {
    const wrap = el.scatterChart;
    if (!filtered.length) {
      wrap.innerHTML = '<div class="chart-empty">No diamonds match your filters yet.</div>';
      return;
    }
    const W = 640, H = 300, M = { top: 12, right: 16, bottom: 34, left: 56 };
    const plotW = W - M.left - M.right, plotH = H - M.top - M.bottom;

    let points = filtered;
    const SAMPLE_CAP = 550;
    if (points.length > SAMPLE_CAP) {
      const step = points.length / SAMPLE_CAP;
      const sampled = [];
      for (let i = 0; i < SAMPLE_CAP; i++) sampled.push(points[Math.floor(i * step)]);
      points = sampled;
    }

    const caratExtent = [arrMin(filtered, function (d) { return d.carat; }), arrMax(filtered, function (d) { return d.carat; })];
    const priceExtent = [arrMin(filtered, function (d) { return d.price; }), arrMax(filtered, function (d) { return d.price; })];
    const cPad = (caratExtent[1] - caratExtent[0]) * 0.06 || 0.1;
    const pPad = (priceExtent[1] - priceExtent[0]) * 0.08 || 100;
    const xDomain = [Math.max(0, caratExtent[0] - cPad), caratExtent[1] + cPad];
    const yDomain = [Math.max(0, priceExtent[0] - pPad), priceExtent[1] + pPad];

    const x = function (v) { return M.left + ((v - xDomain[0]) / (xDomain[1] - xDomain[0])) * plotW; };
    const y = function (v) { return M.top + plotH - ((v - yDomain[0]) / (yDomain[1] - yDomain[0])) * plotH; };

    const xTicks = niceTicks(xDomain[0], xDomain[1], 6);
    const yTicks = niceTicks(yDomain[0], yDomain[1], 5);

    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
    yTicks.forEach(function (t) {
      const yy = y(t);
      svg += '<line class="grid-line" x1="' + M.left + '" x2="' + (W - M.right) + '" y1="' + yy + '" y2="' + yy + '"/>';
      svg += '<text class="axis-label" x="' + (M.left - 8) + '" y="' + (yy + 3) + '" text-anchor="end">' + fmtMoneyCompact(t) + '</text>';
    });
    xTicks.forEach(function (t) {
      const xx = x(t);
      svg += '<text class="axis-label" x="' + xx + '" y="' + (H - M.bottom + 16) + '" text-anchor="middle">' + t.toFixed(1) + 'ct</text>';
    });
    svg += '<line class="axis-line" x1="' + M.left + '" x2="' + M.left + '" y1="' + M.top + '" y2="' + (H - M.bottom) + '"/>';
    svg += '<line class="axis-line" x1="' + M.left + '" x2="' + (W - M.right) + '" y1="' + (H - M.bottom) + '" y2="' + (H - M.bottom) + '"/>';

    points.forEach(function (d) {
      const color = CLARITY_COLORS[d.clarity] || '#888';
      svg += '<circle class="scatter-dot" cx="' + x(d.carat).toFixed(1) + '" cy="' + y(d.price).toFixed(1) +
        '" r="4" fill="' + color + '"><title>' + d.shape + ' ' + d.carat.toFixed(2) + 'ct, ' + d.color + '/' + d.clarity +
        ', ' + fmtMoney(d.price) + '</title></circle>';
    });
    svg += '</svg>';
    wrap.innerHTML = svg;

    const legend = '<div class="legend-row">' + CLARITY_GRADES.map(function (g) {
      return '<span class="legend-item"><span class="legend-swatch" style="background:' + CLARITY_COLORS[g] + '"></span>' + g + '</span>';
    }).join('') + '</div>';
    wrap.innerHTML += legend;

    const hint = wrap.closest('.chart-card').querySelector('.chart-card-hint');
    if (filtered.length > SAMPLE_CAP) {
      hint.textContent = 'Showing a sample of ' + SAMPLE_CAP.toLocaleString('en-US') + ' of ' + filtered.length.toLocaleString('en-US') + ' results · color = clarity';
    } else {
      hint.textContent = 'Each dot is a diamond in your current results · color = clarity';
    }
  }

  function renderBarChart(filtered) {
    const wrap = el.barChart;
    if (!filtered.length) {
      wrap.innerHTML = '<div class="chart-empty">No data to chart.</div>';
      return;
    }
    const groups = {};
    filtered.forEach(function (d) {
      if (!groups[d.shape]) groups[d.shape] = { sum: 0, count: 0 };
      groups[d.shape].sum += d.price;
      groups[d.shape].count++;
    });
    const rows = Object.keys(groups).map(function (shape) {
      return { shape: shape, avg: groups[shape].sum / groups[shape].count, count: groups[shape].count };
    }).sort(function (a, b) { return b.avg - a.avg; });

    const W = 320, rowH = 28, M = { top: 6, right: 54, bottom: 6, left: 66 };
    const plotW = W - M.left - M.right;
    const H = rows.length * rowH + M.top + M.bottom;
    const maxAvg = arrMax(rows, function (r) { return r.avg; });

    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
    rows.forEach(function (r, i) {
      const yy = M.top + i * rowH;
      const barW = (r.avg / maxAvg) * plotW;
      svg += '<text class="bar-cat-label" x="' + (M.left - 8) + '" y="' + (yy + rowH / 2 + 4) + '" text-anchor="end">' + r.shape + '</text>';
      svg += '<rect class="bar-rect" x="' + M.left + '" y="' + (yy + 5) + '" width="' + Math.max(2, barW) + '" height="' + (rowH - 12) + '" rx="2" fill="#a9782f"><title>' + r.shape + ': avg ' + fmtMoney(r.avg) + ' (' + r.count + ' diamonds)</title></rect>';
      svg += '<text class="bar-value-label" x="' + (M.left + barW + 6) + '" y="' + (yy + rowH / 2 + 4) + '">' + fmtMoneyCompact(r.avg) + '</text>';
    });
    svg += '</svg>';
    wrap.innerHTML = svg;
  }

  /* ---------------------------------------------------------------------
     10. Results table
     --------------------------------------------------------------------- */
  function sortResults(list) {
    const sorted = list.slice();
    switch (state.sort) {
      case 'price_asc': sorted.sort(function (a, b) { return a.price - b.price; }); break;
      case 'price_desc': sorted.sort(function (a, b) { return b.price - a.price; }); break;
      case 'carat_desc': sorted.sort(function (a, b) { return b.carat - a.carat; }); break;
      case 'ppc_asc': sorted.sort(function (a, b) { return a.ppc - b.ppc; }); break;
      case 'value_desc':
      default: sorted.sort(function (a, b) { return b.value - a.value; }); break;
    }
    return sorted;
  }

  function renderTable(filtered) {
    const sorted = sortResults(filtered);
    const bestId = sorted.length ? sorted.reduce(function (a, b) { return b.value > a.value ? b : a; }, sorted[0])._id : null;
    const visibleCount = Math.min(state.pageSize * state.page, sorted.length);
    const rows = sorted.slice(0, visibleCount);

    if (!rows.length) {
      el.resultsBody.innerHTML = '<tr><td colspan="8"><div class="empty-state"><strong>No diamonds match your filters</strong>Try widening your budget or carat range.</div></td></tr>';
      el.loadMoreBtn.style.display = 'none';
      el.tableCountLabel.textContent = '';
      return;
    }

    el.resultsBody.innerHTML = rows.map(function (d) {
      const isBest = d._id === bestId;
      return '<tr data-id="' + d._id + '"' + (isBest ? ' class="best-row"' : '') + '>' +
        '<td class="cell-shape">' + d.shape + (isBest ? ' <span class="badge badge-best">Best value</span>' : '') + '</td>' +
        '<td>' + d.carat.toFixed(2) + '</td>' +
        '<td>' + d.cut + '</td>' +
        '<td><span class="badge">' + d.color + '</span></td>' +
        '<td><span class="badge">' + d.clarity + '</span></td>' +
        '<td class="cell-price">' + fmtMoney(d.price) + '</td>' +
        '<td>' + fmtMoney(d.ppc) + '</td>' +
        '<td><span class="view-link">View →</span></td>' +
        '</tr>';
    }).join('');

    el.resultsBody.querySelectorAll('tr[data-id]').forEach(function (tr) {
      tr.addEventListener('click', function () {
        openModal(parseInt(tr.getAttribute('data-id'), 10));
      });
    });

    el.tableCountLabel.textContent = 'Showing ' + rows.length.toLocaleString('en-US') + ' of ' + sorted.length.toLocaleString('en-US');
    el.loadMoreBtn.style.display = visibleCount >= sorted.length ? 'none' : 'inline-block';
  }

  /* ---------------------------------------------------------------------
     11. Modal
     --------------------------------------------------------------------- */
  function openModal(id) {
    const d = DATA.find(function (x) { return x._id === id; });
    if (!d) return;
    el.modalCard.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:22px;">' +
        '<div>' +
          '<div style="font-family:Inter,sans-serif;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;color:#a9782f;">' + d.shape + ' Cut Diamond</div>' +
          '<div style="font-family:\'Cormorant Garamond\',Georgia,serif;font-size:34px;font-weight:600;margin-top:6px;color:#1c1916;">' + fmtMoney(d.price) + '</div>' +
        '</div>' +
        '<button type="button" id="modalCloseBtn" style="border:1px solid #ece3c9;background:#fbf8f2;width:32px;height:32px;border-radius:2px;font-size:14px;cursor:pointer;color:#7c7361;">✕</button>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px 14px;margin-bottom:20px;padding-bottom:20px;border-bottom:1px solid #ece3c9;">' +
        modalStat('Carat', d.carat.toFixed(2)) +
        modalStat('Cut', d.cut) +
        modalStat('Color', d.color) +
        modalStat('Clarity', d.clarity) +
        modalStat('Polish', d.polish) +
        modalStat('Symmetry', d.symmetry) +
        modalStat('Fluorescence', d.fluor) +
        modalStat('Depth', d.depth + '%') +
        modalStat('Table', d.table + '%') +
      '</div>' +
      '<div style="background:#fbf8f2;border:1px solid #ece3c9;border-radius:4px;padding:14px 17px;font-family:Inter,sans-serif;font-size:12.5px;color:#4a4438;">' +
        '<strong style="color:#1c1916;">Price per carat:</strong> ' + fmtMoney(d.ppc) + ' &nbsp;·&nbsp; ' +
        '<strong style="color:#1c1916;">Quality score:</strong> ' + d.quality.toFixed(1) + ' / 7' +
      '</div>';
    $('modalCloseBtn').addEventListener('click', closeModal);
    el.modalOverlay.classList.add('open');
  }
  function modalStat(label, value) {
    return '<div><div style="font-family:Inter,sans-serif;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#aca084;margin-bottom:4px;">' + label + '</div><div style="font-family:\'Cormorant Garamond\',Georgia,serif;font-size:18px;font-weight:600;color:#1c1916;">' + value + '</div></div>';
  }
  function closeModal() { el.modalOverlay.classList.remove('open'); }
  el.modalOverlay.addEventListener('click', function (e) { if (e.target === el.modalOverlay) closeModal(); });

  /* ---------------------------------------------------------------------
     12. Master render
     --------------------------------------------------------------------- */
  function renderAll() {
    const filtered = getFiltered();
    renderSummary(filtered);
    renderScatter(filtered);
    renderBarChart(filtered);
    renderTable(filtered);
  }

  /* ---------------------------------------------------------------------
     13. Wire up static controls
     --------------------------------------------------------------------- */
  function initControls() {
    buildShapeGrid();
    buildChipRow(el.cutChips, CUT_ORDER, state.cuts);
    buildChipRow(el.polishChips, POLISH_ORDER, state.polish);
    buildChipRow(el.symmetryChips, SYMMETRY_ORDER, state.symmetry);
    buildChipRow(el.fluorChips, FLUOR_ORDER, state.fluor);

    el.budgetQuickpicks.querySelectorAll('button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const max = Math.min(parseInt(btn.getAttribute('data-max'), 10), GLOBAL.priceMax);
        el.priceMax.value = max;
        priceSliderUpdate('max');
      });
    });

    el.advancedToggle.addEventListener('click', function () {
      el.advancedToggle.classList.toggle('open');
      el.advancedBody.classList.toggle('open');
    });

    el.sortSelect.addEventListener('change', function () {
      state.sort = el.sortSelect.value;
      state.page = 1;
      renderAll();
    });

    el.loadMoreBtn.addEventListener('click', function () {
      state.page += 1;
      renderTable(getFiltered());
    });

    el.resetFilters.addEventListener('click', function () {
      state.shapes.clear(); state.cuts.clear(); state.polish.clear();
      state.symmetry.clear(); state.fluor.clear();
      state.sort = 'value_desc'; state.page = 1;
      el.sortSelect.value = 'value_desc';
      document.querySelectorAll('.shape-btn.active, .chip.active').forEach(function (b) { b.classList.remove('active'); });

      el.priceMin.value = GLOBAL.priceMin; el.priceMax.value = 5000; priceSliderUpdate('max');
      el.caratMin.value = GLOBAL.caratMin; el.caratMax.value = GLOBAL.caratMax; caratSliderUpdate('max');
      el.colorMin.value = 0; el.colorMax.value = 7; colorSliderUpdate('max');
      el.clarityMin.value = 0; el.clarityMax.value = 7; claritySliderUpdate('max');

      renderAll();
    });
  }

  /* ---------------------------------------------------------------------
     14. Init
     --------------------------------------------------------------------- */
  function init() {
    initSliders();
    initControls();
    markQuickpick();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
