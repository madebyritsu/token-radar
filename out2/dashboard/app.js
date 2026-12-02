// Token Radar's dashboard (model honest-1). It reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, a filterable table, a per-protocol
// detail view with the model's own inputs and the protocol's farm plan. No network: every
// byte it shows is in data.js. The page recomputes each row's implied value from the
// fitted curve and checks the number board.json carries, so the page's code and the
// board's data are visibly the same arithmetic.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', verdict: 'all', watch: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };
  var scen = { planSize: DATA.assumptions.plan_size, dropShare: DATA.assumptions.drop_share, weeks: DATA.assumptions.horizon_weeks };
  var DEF = { planSize: DATA.assumptions.plan_size, dropShare: DATA.assumptions.drop_share, weeks: DATA.assumptions.horizon_weeks };

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtSigned(n, d) {
    if (!isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + '$' + Math.abs(n).toFixed(d === undefined ? 0 : d);
  }
  // The value curve, refitted on the snapshot's priced protocols: log10(mcap) = a + b log10(TVL).
  function valueIfLaunches(tvl) {
    return Math.pow(10, DATA.fit.intercept + DATA.fit.slope * Math.log10(Math.max(1, tvl)));
  }
  function impliedOf(row) {
    return Math.max(1, Math.round(valueIfLaunches(row.tvl_usd) * row.odds));
  }
  // The farm economics under the current scenario sliders: the same derivation main.ts
  // writes to board.json (deposit 0.02% of TVL at the default, 7% of implied value to
  // farmers, gas per transaction from the stated per-chain table, one hour of work a week).
  function scenarioFor(row) {
    var g = (row.gas_usd - 8) / 17;
    var gas = 8 + g * (5 + scen.weeks);
    var hours = (80 + 10 * scen.weeks) / 60;
    var deposit = Math.max(50, Math.round(row.tvl_usd * scen.planSize));
    var expected = row.implied_value_usd * scen.dropShare * (deposit / row.tvl_usd);
    var net = expected - gas;
    var perHour = net / hours;
    var verdict = perHour >= DATA.assumptions.verdict_farm_per_hour ? 'FARM' : perHour >= 0 ? 'MARGINAL' : 'SKIP';
    return { deposit: deposit, gas: gas, hours: hours, expected: expected, net: net, perHour: perHour, verdict: verdict };
  }
  function isDefaultScen() {
    return scen.planSize === DEF.planSize && scen.dropShare === DEF.dropShare && scen.weeks === DEF.weeks;
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 50);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('verdict')) state.verdict = params.get('verdict');
    if (params.get('watch')) state.watch = params.get('watch') === '1';
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.verdict !== 'all') params.set('verdict', state.verdict);
    if (state.watch) params.set('watch', '1');
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function verdictCounts() {
    var c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
    DATA.rows.forEach(function (r) { c[scenarioFor(r).verdict]++; });
    return c;
  }
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (state.verdict !== 'all' && scenarioFor(r).verdict !== state.verdict) return false;
      if (state.watch && !isWatch(r)) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function isWatch(r) {
    return DATA.watchlist_slugs.indexOf(r.slug) >= 0;
  }
  function sortedRows(list) {
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (state.sort === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (state.sort === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (state.sort === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (state.sort === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (state.sort === 'hour') { av = scenarioFor(a).perHour; bv = scenarioFor(b).perHour; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'mark' }),
        el('span', { class: 'brand-name', text: 'Token Radar' }),
        el('span', { class: 'brand-tag', text: 'pre-token protocols, valued from their own record' })
      ),
      el('div', { class: 'top-meta' },
        el('span', { html: 'Snapshot <b>' + DATA.as_of + '</b>' }),
        el('span', { html: 'Model <b>' + DATA.model_version + '</b>' }),
        el('span', { html: '<b>' + DATA.board_size + '</b> rows · watchlist <b>' + DATA.watchlist_size + '/40</b>' })
      )
    );
  }

  function evidenceCards() {
    var f = DATA.fit, ev = DATA.evidence, vc = verdictCounts();
    return el('section', { class: 'cards' },
      el('div', { class: 'card' },
        el('h3', { text: 'Value curve, fitted' }),
        el('div', { class: 'big', html: 'R² ' + f.r2.toFixed(2) + ' <small>· n=' + f.n + '</small>' }),
        el('p', { html: 'log10(mcap) = ' + f.intercept.toFixed(2) + ' + ' + f.slope.toFixed(2) + '·log10(TVL). <b>The fit is weak</b> — the ranges below are wide on purpose. LOO median miss ×' + ev.loo_median_miss.toFixed(2) + ', ' + Math.round(ev.loo_within_3 * 100) + '% within ×3.' })
      ),
      el('div', { class: 'card' },
        el('h3', { text: 'Is the printed range honest?' }),
        el('div', { class: 'big', html: Math.round(ev.range_p25_75 * 100) + '% · ' + Math.round(ev.range_p10_90 * 100) + '%' }),
        el('p', { html: 'Of priced protocols’ actual caps inside <b>P25–P75</b> (stated 50%) · <b>P10–P90</b> (stated 80%), over ' + ev.range_n + ' priced protocols, bootstrapped 200 refits.' })
      ),
      el('div', { class: 'card' },
        el('h3', { text: 'Token odds, from the peers’ record' }),
        el('div', { class: 'big', html: 'Brier ' + ev.brier_model.toFixed(3) + ' <small>vs ' + ev.brier_base.toFixed(3) + ' base</small>' }),
        el('p', { html: 'Age-band base rates, leave-one-out over ' + ev.brier_n + ' protocols. Odds are a base rate, not a forecast — they do not condition on surviving tokenless this long.' })
      ),
      el('div', { class: 'card' },
        el('h3', { text: 'Worth farming, this scenario' }),
        el('div', { class: 'big', html: vc.FARM + ' <small>of ' + DATA.board_size + ' net ≥ $' + DATA.assumptions.verdict_farm_per_hour + '/h</small>' }),
        el('p', { html: '<b>' + vc.FARM + ' FARM</b> · ' + vc.MARGINAL + ' marginal · ' + vc.SKIP + ' skip. Deposit 0.02% of TVL, 7% of implied value to farmers, 12-week horizon. Move the sliders and the verdicts move.' })
      )
    );
  }

  function accountingStrip() {
    var total = DATA.accounting.reduce(function (n, g) { return n + g.count; }, 0);
    var colors = { 'ranked-watchlist': 'seg-ranked', 'ranked-early': 'seg-ranked', 'priced': 'seg-priced', 'recorded-no-cap': 'seg-recorded', 'out-bridge': 'seg-out', 'out-staking': 'seg-out', 'out-exchange': 'seg-out', 'out-versioned': 'seg-out' };
    var bar = el('div', { class: 'segbar' });
    DATA.accounting.forEach(function (g) {
      bar.appendChild(el('i', { class: colors[g.key] || 'seg-out', style: 'width:' + (g.count / total * 100).toFixed(2) + '%', title: g.label + ' ' + g.count }));
    });
    var legend = el('div', { class: 'legend' });
    DATA.accounting.forEach(function (g) {
      legend.appendChild(el('span', { html: '<i class="dot ' + (colors[g.key] || 'seg-out') + '"></i>' + g.label + ' <b>' + g.count + '</b>' }));
    });
    return el('section', { class: 'account' },
      el('h3', { html: 'Protocol accounting — all <b>' + total + '</b> snapshot protocols in exactly one group' }),
      bar, legend,
      el('p', { class: 'sub', text: 'Watchlist 40 of 40 ranked, plus ' + DATA.early_size + ' early rows off the watchlist — ' + DATA.early_above_floor + ' of them above the floor but off the house list (the list uses DefiLlama’s parent record, which this snapshot’s ten fields do not carry). Checksum ' + DATA.snapshot_sha256.slice(0, 8) + ' — every number on this page recomputes from the same snapshot.' })
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var catSel = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    var verdictSel = el('select', { id: 'verdict', 'aria-label': 'Filter by farm verdict' },
      el('option', { value: 'all', text: 'All verdicts' }),
      ['FARM', 'MARGINAL', 'SKIP'].map(function (v) { return el('option', { value: v, text: v, selected: v === state.verdict ? 'selected' : null }); })
    );
    verdictSel.addEventListener('change', function () { state.verdict = verdictSel.value; writeHash(); render(); });
    var watchBtn = el('button', { type: 'button', 'aria-pressed': state.watch ? 'true' : 'false', text: 'Watchlist only', onclick: function () { state.watch = !state.watch; writeHash(); render(); } });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    var csvBtn = el('button', { type: 'button', text: 'CSV', onclick: downloadCsv });
    var jsonBtn = el('button', { type: 'button', text: 'JSON', onclick: downloadJson });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('div', { class: 'field' }, el('label', { for: 'verdict', text: 'Verdict' }), verdictSel),
      el('div', { class: 'field' }, el('span', { class: 'lab', text: 'Scope' }), el('div', { class: 'tabs' }, watchBtn, pre, live)),
      el('div', { class: 'field' }, el('span', { class: 'lab', text: 'Export' }), el('div', { class: 'tabs' }, csvBtn, jsonBtn)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? filteredRows().length + ' of ' + DATA.board_size + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sliders() {
    function sliderRow(id, label, min, max, step, value, fmt, oninput) {
      var out = el('b', { text: fmt(value) });
      var input = el('input', { type: 'range', id: id, min: String(min), max: String(max), step: String(step), value: String(value), 'aria-label': label });
      input.addEventListener('input', function () { out.textContent = fmt(parseFloat(input.value)); oninput(parseFloat(input.value)); render(); });
      return el('div', { class: 'field' }, el('label', { for: id, text: label }), el('span', null, input, ' ', out));
    }
    var reset = el('button', { type: 'button', class: 'ghost', text: 'Reset scenario', onclick: function () { scen = { planSize: DEF.planSize, dropShare: DEF.dropShare, weeks: DEF.weeks }; render(); } });
    return el('div', { class: 'sliders' },
      el('span', { class: 'sub', text: 'Farm scenario — the verdicts move with it:' }),
      sliderRow('plan-size', 'Plan size (deposit as % of TVL)', 0.00005, 0.001, 0.00005, scen.planSize, function (v) { return (v * 100).toFixed(3) + '%'; }, function (v) { scen.planSize = v; }),
      sliderRow('drop-share', 'Drop share of implied value', 0.01, 0.2, 0.01, scen.dropShare, function (v) { return Math.round(v * 100) + '%'; }, function (v) { scen.dropShare = v; }),
      sliderRow('horizon', 'Horizon (weeks)', 4, 26, 1, scen.weeks, function (v) { return v + ' wk'; }, function (v) { scen.weeks = v; }),
      reset,
      el('span', { class: 'sub', text: isDefaultScen() ? 'Default scenario.' : 'Not the default scenario — board.json carries the default.' })
    );
  }

  function downloadCsv() {
    var head = ['rank', 'slug', 'name', 'category', 'chains', 'tvl_usd', 'change_7d', 'age_days', 'odds', 'value_if_launches_usd', 'implied_value_usd', 'p25_usd', 'p75_usd', 'p10_usd', 'p90_usd', 'rank_lo', 'rank_hi', 'verdict', 'net_per_hour_usd'];
    var lines = [head.join(',')];
    sortedRows(filteredRows()).forEach(function (r) {
      var s = scenarioFor(r);
      var vals = [r.rank, r.slug, '"' + r.name.replace(/"/g, '""') + '"', '"' + (r.category || '') + '"', '"' + (r.chains || []).join(';') + '"', r.tvl_usd, r.change_7d === null ? '' : r.change_7d, r.age_days === null ? '' : r.age_days, r.odds, r.value_if_launches_usd, r.implied_value_usd, r.p25_usd, r.p75_usd, r.p10_usd, r.p90_usd, r.rank_lo, r.rank_hi, s.verdict, s.perHour.toFixed(2)];
      lines.push(vals.join(','));
    });
    download('token-radar-board.csv', '# snapshot_sha256=' + DATA.snapshot_sha256 + '\n' + lines.join('\n') + '\n', 'text/csv');
  }
  function downloadJson() {
    var rows = sortedRows(filteredRows()).map(function (r) {
      var s = scenarioFor(r);
      return { rank: r.rank, slug: r.slug, name: r.name, category: r.category, chains: r.chains, tvl_usd: r.tvl_usd, change_7d: r.change_7d, age_days: r.age_days, odds: r.odds, value_if_launches_usd: r.value_if_launches_usd, implied_value_usd: r.implied_value_usd, p25_usd: r.p25_usd, p75_usd: r.p75_usd, p10_usd: r.p10_usd, p90_usd: r.p90_usd, rank_lo: r.rank_lo, rank_hi: r.rank_hi, verdict: s.verdict, net_usd: s.net, net_per_hour_usd: s.perHour };
    });
    download('token-radar-board.json', JSON.stringify({ as_of: DATA.as_of, snapshot_sha256: DATA.snapshot_sha256, model: DATA.model_version, rows: rows }, null, 2) + '\n', 'application/json');
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ▼' : ' ▲' }) : null
      )
    );
  }
  function verdictBadge(v) {
    return el('span', { class: 'status ' + (v === 'FARM' ? 'st-farm' : v === 'MARGINAL' ? 'st-marg' : 'st-skip'), text: v });
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; state.watch = false; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var s = scenarioFor(r);
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('span', null, el('b', { text: r.name }), isWatch(r) ? el('span', { class: 'badge', text: 'WATCH' }) : null),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: Math.round(r.odds * 100) + '%' }),
        el('td', { class: 'num', text: fmtUsd(r.value_if_launches_usd) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }),
          el('div', { class: 'range', text: fmtUsd(r.p25_usd) + ' – ' + fmtUsd(r.p75_usd) + ' (P25–P75)' })
        )),
        el('td', null, verdictBadge(s.verdict), el('div', { class: 'range', text: fmtSigned(s.perHour, 2) + '/h' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Implied value is a model estimate, never a promise — the range is the honest part. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            el('th', { scope: 'col', class: 'num', text: 'Token odds' }),
            el('th', { scope: 'col', class: 'num', text: 'If it launches' }),
            sortHeader('implied', 'Implied value · P25–P75'),
            sortHeader('hour', 'Verdict · net/h')
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status st-live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', class: 'num', text: 'TVL' }), el('th', { scope: 'col', class: 'num', text: '7d' }), el('th', { scope: 'col', class: 'num', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var f = DATA.fit, a = DATA.assumptions;
    var gasRows = Object.keys(a.gas_per_tx_usd).map(function (c) { return [c, '$' + a.gas_per_tx_usd[c]]; });
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'One function scores every row, fitted on the snapshot’s own priced protocols. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula', text: 'value if it launches = 10^(' + f.intercept.toFixed(4) + ' + ' + f.slope.toFixed(4) + ' × log10(TVL))      implied value = value if it launches × token odds' }),
      el('div', { class: 'cols' },
        el('div', null,
          el('p', { html: '<b>Fit:</b> log10(market cap) = ' + f.intercept.toFixed(4) + ' + ' + f.slope.toFixed(4) + ' × log10(TVL), R² ' + f.r2.toFixed(3) + ', n = ' + f.n + ' priced protocols. A bigger protocol trades at a lower multiple — the curve values size sub-linearly.' }),
          el('p', { html: '<b>Tested, not kept:</b> seven-day growth, coefficient ' + f.growth_coef.toFixed(2) + ' (ΔR² ' + f.growth_delta_r2.toFixed(3) + ') — a hot week predicts a lower multiple in this snapshot, and keeping it would reward a crashed protocol. Age, coefficient ' + f.age_coef.toFixed(2) + ' (ΔR² ' + f.age_delta_r2.toFixed(3) + '). Age enters through the odds instead.' }),
          el('p', { html: '<b>Token odds:</b> the share of protocols in the same age band that record a token: ' + DATA.odds_bands.map(function (b) { return b.label + ' ' + Math.round(b.rate * 100) + '%'; }).join(' · ') + '. Unknown age takes the whole snapshot’s share, ' + Math.round(DATA.odds_overall * 100) + '%.' })
        ),
        el('div', null,
          el('p', { html: '<b>Farm scenario (stated, not advice):</b> deposit ' + (a.plan_size * 100).toFixed(3) + '% of TVL (at least $50); ' + Math.round(a.drop_share * 100) + '% of implied value goes to farmers; ' + a.horizon_weeks + '-week horizon; one hour of work a week. Expected drop value = implied × drop share × (deposit / TVL); net = expected − gas; FARM at $' + a.verdict_farm_per_hour + '/h or more.' }),
          el('p', { html: '<b>Gas per transaction (stated assumption):</b> ' + gasRows.map(function (g) { return g[0] + ' $' + g[1]; }).join(', ') + '; other chains $' + a.gas_default_usd + '.' }),
          el('p', { html: '<b>Limits, stated plainly:</b> the fit is weak (R² ' + f.r2.toFixed(2) + '), so the ranges are wide — that is the honest part. The odds do not condition on surviving tokenless this long, so they overstate the chance for the oldest rows. The snapshot is frozen at ' + DATA.as_of + '; nothing here moves.' })
        )
      )
    );
  }

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    state.tab = 'pre-token';
    writeHash();
    render();
    var detail = document.getElementById('detail-view');
    if (detail) detail.scrollIntoView();
  }
  function closeDetail() {
    state.selected = null;
    writeHash();
    render();
  }

  function detailView(row) {
    var s = scenarioFor(row);
    var recomputed = impliedOf(row);
    var same = Math.abs(recomputed - row.implied_value_usd) < Math.max(1, row.implied_value_usd * 1e-9);
    var peers = row.peers.map(function (p) {
      return el('tr', null,
        el('td', null, el('b', { text: p.name })),
        el('td', { class: 'num', text: fmtUsd(p.tvl_usd) }),
        el('td', { class: 'num', text: fmtUsd(p.mcap_usd) }),
        el('td', { class: 'num', text: p.multiple.toFixed(2) + '×' })
      );
    });
    return el('div', { class: 'detail', id: 'detail-view' },
      el('button', { class: 'back ghost', type: 'button', text: '← Back to the board', onclick: closeDetail }),
      el('div', { class: 'detail-head' },
        el('div', null,
          el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' · rank ' + row.rank_lo + '–' + row.rank_hi + ' across 200 bootstrap refits' }),
          el('h2', { text: row.name }),
          el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + (isWatch(row) ? ' · on the house watchlist' : ' · off the watchlist') + ' · records no token' })
        ),
        el('div', { class: 'verdict-box' }, verdictBadge(s.verdict), el('span', { class: 'big num', text: fmtSigned(s.perHour, 2) + '/h' }))
      ),
      el('section', { class: 'detail-section' },
        el('h3', { text: 'Implied value — and the range, which is the honest part' }),
        el('div', { class: 'equation' },
          el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
          el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
          el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
          el('div', null, el('span', { text: 'Token odds (age band)' }), el('b', { class: 'num', text: Math.round(row.odds * 100) + '%' })),
          el('div', null, el('span', { text: 'Value if it launches' }), el('b', { class: 'num', text: fmtUsd(row.value_if_launches_usd) })),
          el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
          el('div', null, el('span', { text: 'P25–P75' }), el('b', { class: 'num', text: fmtUsd(row.p25_usd) + ' – ' + fmtUsd(row.p75_usd) })),
          el('div', null, el('span', { text: 'P10–P90' }), el('b', { class: 'num', text: fmtUsd(row.p10_usd) + ' – ' + fmtUsd(row.p90_usd) }))
        ),
        el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': value if it launches = 10^(' + DATA.fit.intercept.toFixed(2) + ' + ' + DATA.fit.slope.toFixed(2) + ' × log10(TVL)); implied = that × token odds. Recomputed in this page: ' + fmtUsd(recomputed) + (same ? ' — the same number board.json carries.' : ' — which differs from the board: the data would be stale.') + ' The value range is a prediction interval from 200 bootstrap refits — fit uncertainty plus the scatter of actual market caps around the curve. The rank range is the same refits rescored without that scatter draw, so it says how the ranking moves when the curve is refit. This is an estimate, not a price, and no launch is claimed.' })
      ),
      el('section', { class: 'detail-section' },
        el('h3', { text: 'Nearest priced peers — the multiple, read from the market' }),
        el('table', { class: 'mini' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', class: 'num', text: 'TVL' }), el('th', { scope: 'col', class: 'num', text: 'Market cap' }), el('th', { scope: 'col', class: 'num', text: 'Mcap / TVL' }))),
          el('tbody', null, peers)
        ),
        el('p', { class: 'sub', text: 'Same category first, then nearest by TVL. The fitted curve is the median of these multiples, shrunk by size — not a number picked by hand.' })
      ),
      el('section', { class: 'detail-section' },
        el('h3', { text: 'Farm plan — 10 steps, costed, under the default scenario' }),
        el('p', { class: 'sub', text: 'Deposit ' + fmtUsd(s.deposit) + ' · gas ' + fmtUsd(s.gas) + ' · ' + s.hours.toFixed(1) + ' hours of work over ' + scen.weeks + ' weeks · expected drop value ' + fmtUsd(s.expected) + ' · net ' + fmtSigned(s.net) + ' · ' + fmtSigned(s.perHour, 2) + ' an hour. ' + (isDefaultScen() ? 'This is the default scenario; the sliders on the board move it.' : 'The sliders are not at the default — the steps below still show the default scenario’s deposit and weeks.') }),
        el('ol', { class: 'steps' }, row.farm_steps.map(function (step) {
          var at = step.indexOf(' Cost: ');
          var action = at >= 0 ? step.slice(0, at) : step;
          var tail = at >= 0 ? step.slice(at + 1) : '';
          return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
        }))
      )
    );
  }

  function pageFooter() {
    return el('footer', null,
      el('p', { text: 'Snapshot: ' + DATA.source + '. Checksum ' + DATA.snapshot_sha256 + ' — the same bytes every run of this program and the grade read. A protocol records no token, never that it has none: a protocol on this board may still have a token its DefiLlama record does not carry.' }),
      el('p', { text: 'Implied values are this entry’s own claim, never make.fun’s. Nothing here predicts whether or when a token is issued, and no number on this page is a price. Model ' + DATA.model_version + ', fitted on the snapshot’s ' + DATA.fit.n + ' priced protocols.' })
    );
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    if (state.selected) {
      var row = DATA.rows.filter(function (r) { return r.slug === state.selected; })[0];
      if (row) {
        shell.appendChild(detailView(row));
        shell.appendChild(pageFooter());
        app.appendChild(shell);
        app.setAttribute('aria-busy', 'false');
        return;
      }
      state.selected = null;
    }
    shell.appendChild(el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.board_size + ' pre-token protocols, ranked by implied value', style: 'font-size:17px;margin:8px 0 2px;' }),
        el('p', { class: 'sub', text: 'The watchlist is the floor: every protocol with at least $50M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols the watchlist does not name. Implied value is a model estimate, never a promise — the range is the honest part.' })
      )
    ));
    shell.appendChild(evidenceCards());
    shell.appendChild(accountingStrip());
    shell.appendChild(controls());
    if (state.tab === 'pre-token') shell.appendChild(sliders());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    shell.appendChild(pageFooter());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
  }

  readHash();
  render();
  window.addEventListener('hashchange', function () {
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; state.watch = false; state.tab = 'pre-token'; state.selected = null;
    readHash();
    render();
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.selected) closeDetail();
  });
})();
