// Pena — Solana Perps Radar. Reads window.RADAR (data.js, beside this file) and renders
// the board: a simple mode for beginners (one big top pick, plain words) and a
// Pro mode (dense table, KPI strip, evidence tables) like the reference board.
// No network: every byte shown is in data.js. No framework.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('board');
  if (!DATA || !app) return;

  var state = {
    mode: 'simple', verdict: 'all', tier: 'all', category: 'all', chain: 'all',
    q: '', tab: 'pre-token', sort: 'rank', dir: 1, selected: null,
    deposit: 100, dropShare: 0.07, horizon: 8
  };
  var COMPS = DATA.comps || { by_category: {}, global_multiple: 0.21, global_peers: 0 };
  var HOURS_BENCH = 25;      // $25 an hour: the bar a farm must beat
  var TBILL_RATE = 0.04;      // 4% a year, the do-nothing comparison

  /* ---------------- formatting ---------------- */
  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtMoney(n, decimals) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var sign = n < 0 ? '−' : '';
    return sign + '$' + Math.abs(n).toFixed(decimals === undefined ? 0 : decimals);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + ' yr';
    return Math.max(0, Math.round(days)) + ' d';
  }
  function fmtRange(lo, hi) { return fmtUsd(lo) + '–' + fmtUsd(hi); }
  function fmtMiss(v) { return v == null || !isFinite(v) ? '—' : '×' + v.toFixed(2); }
  function fmtShare(v) { return v == null || !isFinite(v) ? '—' : Math.round(v * 100) + '%'; }
  function compFor(category) {
    if (category && COMPS.by_category[category]) return COMPS.by_category[category].multiple;
    return COMPS.global_multiple;
  }

  /* ---------------- scenario math: the sliders re-price every farm ----------------
     Drop = implied value x drop share x (deposit / TVL): your slice of the
     modelled drop, sized by how much of the pool you are. Fees grow with the
     horizon (weekly fee x weeks); hands-on time is setup + weekly minutes.
     At the default scenario (deposit $100, share 7%, 8 weeks) the page shows
     the model's own numbers for each row (its own deposit sized to the
     venue, its own hold); moving a slider re-prices every row live from the
     row's own steps. */
  function dropOf(r) { return r.implied_value_usd * state.dropShare * (state.deposit / r.tvl_usd); }
  function feesOf(r) { return (r.oneoff_gas_usd || 0) + (r.fee_weekly_usd || 0) * state.horizon; }
  function netOf(r) { return dropOf(r) - feesOf(r); }
  function hoursOf(r) { return (r.setup_minutes || 0) / 60 + ((r.minutes_per_week || 0) / 60) * state.horizon; }
  function netPerHourOf(r) { var h = hoursOf(r); return h > 0 ? netOf(r) / h : 0; }
  function verdictOf(r) {
    var net = netOf(r), perHour = netPerHourOf(r);
    if (net > 0 && perHour >= HOURS_BENCH) return 'FARM';
    if (net > 0) return 'MARGINAL';
    return 'SKIP';
  }
  function tbillOf() { return state.deposit * TBILL_RATE * (state.horizon / 52); }
  function isDefaultScenario() {
    return state.deposit === 100 && state.dropShare === 0.07 && state.horizon === 8;
  }
  /* The stored verdict/net are the model's default-scenario numbers; the live
     scenario re-prices them when a slider moves. */
  function shownVerdict(r) { return isDefaultScenario() ? r.verdict : verdictOf(r); }
  function shownNet(r) { return isDefaultScenario() ? r.net_usd : netOf(r); }
  function shownNetPerHour(r) { return isDefaultScenario() ? r.net_per_hour_usd : netPerHourOf(r); }
  function shownFees(r) { return isDefaultScenario() ? r.fees_usd : feesOf(r); }
  function shownDrop(r) { return isDefaultScenario() ? r.drop_usd : dropOf(r); }
  function shownHours(r) { return isDefaultScenario() ? r.hours : hoursOf(r); }

  /* Plain words, no jargon: one line per verdict, plus a per-row reason. */
  function plainLine(r) {
    var v = shownVerdict(r), perHour = shownNetPerHour(r);
    if (v === 'FARM') return 'Worth trying first — it pays about ' + fmtMoney(perHour, 0) + ' an hour after fees.';
    if (v === 'MARGINAL') return 'Worth a look, but the payoff is thin — about ' + fmtMoney(perHour, 0) + ' an hour after fees.';
    return 'Skip this one for now — fees eat the whole modelled drop.';
  }
  function verdictCounts(list) {
    var c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
    list.forEach(function (r) { c[shownVerdict(r)]++; });
    return c;
  }

  /* ---------------- tiny DOM helper (same shape as the v4 board) ---------------- */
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
  function badge(verdict) {
    var cls = verdict === 'FARM' ? 'badge-farm' : verdict === 'MARGINAL' ? 'badge-marginal' : 'badge-skip';
    return el('span', { class: 'badge ' + cls, text: verdict });
  }

  /* ---------------- hash: mode, filters, selection survive reload/share ---------------- */
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var p = new URLSearchParams(hash);
    if (p.get('mode') === 'pro' || p.get('mode') === 'simple') state.mode = p.get('mode');
    if (p.get('q')) state.q = p.get('q');
    if (p.get('v')) state.verdict = p.get('v');
    if (p.get('tier')) state.tier = p.get('tier');
    if (p.get('category')) state.category = p.get('category');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('tab')) state.tab = p.get('tab');
    if (p.get('p')) state.selected = p.get('p');
    if (p.get('dep')) state.deposit = clampNum(parseInt(p.get('dep'), 10), 100, 50000, 100);
    if (p.get('share')) state.dropShare = clampNum(parseFloat(p.get('share')), 0.01, 0.2, 0.07);
    if (p.get('hor')) state.horizon = clampNum(parseInt(p.get('hor'), 10), 4, 26, 8);
  }
  function clampNum(n, lo, hi, fallback) { return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback; }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.mode === 'pro') p.set('mode', 'pro');
    if (state.q) p.set('q', state.q);
    if (state.verdict !== 'all') p.set('v', state.verdict);
    if (state.tier !== 'all') p.set('tier', state.tier);
    if (state.category !== 'all') p.set('category', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.tab !== 'pre-token') p.set('tab', state.tab);
    if (state.selected) p.set('p', state.selected);
    if (!isDefaultScenario()) { p.set('dep', String(state.deposit)); p.set('share', String(Math.round(state.dropShare * 1000) / 10)); p.set('hor', String(state.horizon)); }
    var next = p.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }

  /* Re-render without dropping the user's place: a full rebuild replaces the
     control the user is typing in, so remember focus + caret and put it back. */
  function renderPreservingFocus() {
    var active = document.activeElement;
    var id = active && active.id ? active.id : null;
    var start = active && typeof active.selectionStart === 'number' ? active.selectionStart : null;
    var end = active && typeof active.selectionEnd === 'number' ? active.selectionEnd : null;
    render();
    if (id) {
      var next = document.getElementById(id);
      if (next) {
        next.focus();
        if (start !== null && typeof next.setSelectionRange === 'function') {
          try { next.setSelectionRange(start, end); } catch (e) { /* range inputs: ignore */ }
        }
      }
    }
  }

  /* ---------------- filtering + sorting ---------------- */
  function isWatchlisted(slug) { return (DATA.watchlist || []).indexOf(slug) >= 0; }
  function chainList() {
    var counts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { counts[c] = (counts[c] || 0) + 1; }); });
    return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || (a < b ? -1 : 1); });
  }
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.verdict !== 'all' && shownVerdict(r) !== state.verdict) return false;
      if (state.tier === 'watchlist' && !isWatchlisted(r.slug)) return false;
      if (state.tier === 'early' && isWatchlisted(r.slug)) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'odds') { av = a.token_odds; bv = b.token_odds; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'implied') { av = a.implied_value_usd; bv = b.implied_value_usd; }
      else if (key === 'net-per-hour') { av = shownNetPerHour(a); bv = shownNetPerHour(b); }
      else { av = a.rank; bv = b.rank; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function topPick(list) {
    if (!list.length) return null;
    var farm = list.filter(function (r) { return shownVerdict(r) === 'FARM'; });
    var pool = farm.length ? farm : list;
    return pool.slice().sort(function (a, b) { return shownNetPerHour(b) - shownNetPerHour(a); })[0];
  }

  /* ---------------- export: CSV + JSON of the filtered board ---------------- */
  function download(filename, text, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
  }
  function csvCell(v) {
    var s = String(v === null || v === undefined ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function exportCSV() {
    var list = sortedRows(filteredRows());
    var head = ['slug', 'name', 'category', 'chains', 'tvl_usd', 'change_7d', 'age_days', 'token_odds', 'if_launches_usd', 'implied_value_usd', 'range_p25', 'range_p75', 'range_p10', 'range_p90', 'rank', 'rank_lo', 'rank_hi', 'verdict', 'net_usd', 'net_per_hour_usd', 'fees_usd', 'drop_usd', 'deposit_usd', 'drop_share', 'horizon_weeks'];
    var lines = [head.join(',')];
    list.forEach(function (r) {
      lines.push([
        r.slug, r.name, r.category, (r.chains || []).join('|'), r.tvl_usd, r.change_7d, r.age_days,
        r.token_odds, r.if_launches_usd, r.implied_value_usd, r.range_p25, r.range_p75, r.range_p10, r.range_p90,
        r.rank, r.rank_lo, r.rank_hi, shownVerdict(r),
        Math.round(shownNet(r) * 100) / 100, Math.round(shownNetPerHour(r) * 100) / 100,
        Math.round(shownFees(r) * 100) / 100, Math.round(shownDrop(r) * 100) / 100,
        state.deposit, state.dropShare, state.horizon
      ].map(csvCell).join(','));
    });
    download('solana-perps-radar.csv', lines.join('\n'), 'text/csv');
  }
  function exportJSON() {
    var list = sortedRows(filteredRows()).map(function (r) {
      var copy = {};
      Object.keys(r).forEach(function (k) { copy[k] = r[k]; });
      copy.verdict = shownVerdict(r);
      copy.net_usd = Math.round(shownNet(r) * 100) / 100;
      copy.net_per_hour_usd = Math.round(shownNetPerHour(r) * 100) / 100;
      copy.fees_usd = Math.round(shownFees(r) * 100) / 100;
      copy.drop_usd = Math.round(shownDrop(r) * 100) / 100;
      copy.deposit_usd = state.deposit;
      copy.drop_share = state.dropShare;
      copy.horizon_weeks = state.horizon;
      return copy;
    });
    download('solana-perps-radar.json', JSON.stringify({ as_of: DATA.as_of, model_version: DATA.model_version, scenario: { deposit_usd: state.deposit, drop_share: state.dropShare, horizon_weeks: state.horizon }, rows: list }, null, 2), 'application/json');
  }

  /* ---------------- coverage: manifest check, missing slugs by name ---------------- */
  function manifestChecksum(slugs) {
    var h = 2166136261, text = slugs.join('\n');
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    var out = (h >>> 0).toString(16);
    while (out.length < 8) out = '0' + out;
    return out;
  }
  function coverageAgainstManifest() {
    var manifest = DATA.manifest || { expected_watchlist: DATA.watchlist || [], expected_count: (DATA.watchlist || []).length, checksum: '' };
    var onBoard = {};
    DATA.rows.forEach(function (r) { onBoard[r.slug] = true; });
    var missing = manifest.expected_watchlist.filter(function (s) { return !onBoard[s]; });
    return {
      expected: manifest.expected_count, covered: manifest.expected_count - missing.length,
      missing: missing, intact: manifest.checksum === manifestChecksum(manifest.expected_watchlist)
    };
  }

  /* ---------------- header / lede ---------------- */
  function header() {
    var toggle = el('button', {
      class: 'mode-toggle', type: 'button', 'aria-pressed': state.mode === 'pro' ? 'true' : 'false',
      text: state.mode === 'pro' ? 'Pro mode: on' : 'Mode Pro',
      title: 'Switch between the simple view and the full pro table',
      onclick: function () { state.mode = state.mode === 'pro' ? 'simple' : 'pro'; writeHash(); render(); }
    });
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('img', { class: 'mark', src: 'logo-s.png', alt: 'Pena logo' }), el('span', { class: 'brand-name', text: 'Pena' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: DATA.snapshot || 'DeFiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' }),
        toggle
      )
    );
  }
  function lede() {
    var cov = coverageAgainstManifest();
    var counts = verdictCounts(DATA.rows);
    var farmN = counts.FARM;
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: state.mode === 'pro' ? 'Pre-token perps, ranked by implied value' : 'Which Solana perps are worth farming?' }),
        el('p', { text: state.mode === 'pro'
          ? 'The watchlist is the floor: every Solana protocol with at least ' + fmtUsd(DATA.floor_usd) + ' of TVL and no token on record. Implied value is TVL x a fitted multiple x token odds, from the protocol\u2019s own record. It is a model, not a promise.'
          : 'We rank Solana perps by what a token would be worth if one launches, then check whether farming it pays after fees. ' + farmN + (farmN === 1 ? ' place' : ' places') + ' look worth trying' + (isDefaultScenario() ? ' at the model’s own farm size per venue (deposit sized to the venue).' : ' at a $' + state.deposit.toLocaleString('en-US') + ' deposit.') + ' Tap any row to see why.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: cov.covered + ' / ' + cov.expected + (cov.missing.length ? ' · missing ' + cov.missing.length : '') })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Worth farming, this scenario' }), el('b', { text: counts.FARM + ' of ' + DATA.rows.length })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  /* ---------------- KPI strip + accounting (Pro mode) ---------------- */
  function kpiStrip() {
    var h = DATA.heldout, o = DATA.odds, rh = DATA.range_honesty, b = DATA.bootstrap;
    var counts = verdictCounts(DATA.rows);
    var keptTerms = (h.terms || []).filter(function (t) { return t.kept; }).length;
    var totalTerms = (h.terms || []).length;
    return el('section', { class: 'kpis', 'aria-label': 'Key numbers' },
      el('div', { class: 'kpi' },
        el('span', { class: 'kpi-label', text: 'Out-of-sample miss, walk-forward' }),
        el('span', { class: 'kpi-value', text: fmtMiss(h.walkforward_miss) }),
        el('span', { class: 'kpi-sub', html: 'vs ' + fmtMiss(h.flat_wf) + ' flat · leave-one-out ' + fmtMiss(h.loo_miss) + ' vs ' + fmtMiss(h.flat_loo) })),
      el('div', { class: 'kpi' },
        el('span', { class: 'kpi-label', text: 'Is the printed range honest?' }),
        el('span', { class: 'kpi-value', text: fmtShare(rh.p25_75_wf) + ' · ' + fmtShare(rh.p10_90_wf) }),
        el('span', { class: 'kpi-sub', html: 'of later-listed caps fall inside P25–P75 · P10–P90 (stated 50% · 80%)' })),
      el('div', { class: 'kpi' },
        el('span', { class: 'kpi-label', text: 'Token odds vs base rate, Brier' }),
        el('span', { class: 'kpi-value', text: o.brier.toFixed(3) }),
        el('span', { class: 'kpi-sub', html: 'vs ' + o.base_brier.toFixed(3) + ' base · ' + (o.brier_loo === null || o.brier_loo === undefined ? '' : o.brier_loo.toFixed(3) + ' held-out · ') + o.launched + ' of ' + o.peers + ' peers launched' })),
      el('div', { class: 'kpi' },
        el('span', { class: 'kpi-label', text: 'Terms that survived both tests' }),
        el('span', { class: 'kpi-value', text: keptTerms + ' of ' + totalTerms }),
        el('span', { class: 'kpi-sub', html: 'value-model terms kept · odds fitted by age cohort + category' })),
      el('div', { class: 'kpi' },
        el('span', { class: 'kpi-label', text: 'Worth farming, this scenario' }),
        el('span', { class: 'kpi-value', text: counts.FARM + ' of ' + DATA.rows.length }),
        el('span', { class: 'kpi-sub', html: 'net beats a T-bill and $25 an hour; ' + counts.MARGINAL + ' marginal, ' + counts.SKIP + ' skip' })),
      el('div', { class: 'kpi' },
        el('span', { class: 'kpi-label', text: 'Watchlist ranked' }),
        el('span', { class: 'kpi-value', text: coverageAgainstManifest().covered + ' / ' + coverageAgainstManifest().expected }),
        el('span', { class: 'kpi-sub', html: 'plus ' + DATA.early_size + ' pre-token protocols below the floor · ' + b.refits + ' bootstrap refits' }))
    );
  }
  function accountingBar() {
    var items = DATA.accounting || [];
    var total = 0;
    items.forEach(function (a) { total += a.count; });
    var bar = el('div', { class: 'acct-bar', role: 'img', 'aria-label': total + ' snapshot protocols in exactly one group' });
    items.forEach(function (a) {
      bar.appendChild(el('i', { class: 'g-' + a.group, style: 'width:' + (total ? (a.count / total * 100) : 0) + '%', title: a.label + ': ' + a.count }));
    });
    var legend = el('div', { class: 'acct-legend' });
    items.forEach(function (a) {
      var color = a.group === 'ranked' ? 'var(--accent)' : a.group === 'priced' ? 'var(--info)' : 'var(--surface-3)';
      legend.appendChild(el('span', null,
        el('span', { class: 'dot', style: 'background:' + color }),
        a.label + ' ', el('b', { text: String(a.count) })));
    });
    return el('section', { class: 'panel accounting' },
      el('h3', { text: 'Protocol accounting' }),
      el('p', { class: 'sub', text: 'All ' + total + ' snapshot protocols in exactly one group: ' + DATA.board_size + ' ranked as pre-token, ' + DATA.live_size + ' already record a token, the rest left out by the house list\u2019s own rules.' }),
      bar, legend
    );
  }

  /* ---------------- controls ---------------- */
  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, chain, category', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); renderPreservingFocus(); });
    var catSelect = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    catSelect.addEventListener('change', function () { state.category = catSelect.value; writeHash(); renderPreservingFocus(); });
    var chains = chainList();
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; writeHash(); renderPreservingFocus(); });
    var tierSelect = el('select', { id: 'tier', 'aria-label': 'Filter by tier' },
      el('option', { value: 'all', text: 'All tiers' }),
      el('option', { value: 'watchlist', text: 'Watchlist', selected: state.tier === 'watchlist' ? 'selected' : null }),
      el('option', { value: 'early', text: 'Early (below the floor)', selected: state.tier === 'early' ? 'selected' : null })
    );
    tierSelect.addEventListener('change', function () { state.tier = tierSelect.value; writeHash(); renderPreservingFocus(); });
    function verdictTab(v, label, cls) {
      return el('button', {
        type: 'button', class: cls || '', 'aria-pressed': state.verdict === v ? 'true' : 'false', text: label,
        onclick: function () { state.verdict = v; writeHash(); render(); }
      });
    }
    var counts = verdictCounts(DATA.rows);
    var tabs = el('div', { class: 'tabs', role: 'group', 'aria-label': 'Filter by verdict' },
      verdictTab('all', 'All ' + DATA.rows.length),
      verdictTab('FARM', 'Farm ' + counts.FARM, 'tab-farm'),
      verdictTab('MARGINAL', 'Marginal ' + counts.MARGINAL, 'tab-marginal'),
      verdictTab('SKIP', 'Skip ' + counts.SKIP, 'tab-skip')
    );
    var preTab = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; writeHash(); render(); } });
    var liveTab = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; writeHash(); render(); } });

    function slider(id, label, min, max, step, value, format, onChange) {
      var out = el('span', { class: 'range-val', text: format(value) });
      var input = el('input', { type: 'range', id: id, min: String(min), max: String(max), step: String(step), value: String(value), 'aria-label': label });
      /* Live while dragging: update the state + the label only. Rebuilding the
         controls mid-drag would destroy the slider under the pointer, so the
         board re-prices on 'change' (drag end / keyboard release). */
      input.addEventListener('input', function () { onChange(parseFloat(input.value)); out.textContent = format(parseFloat(input.value)); writeHash(); });
      input.addEventListener('change', function () { renderPreservingFocus(); });
      return el('div', { class: 'field' }, el('label', { for: id, text: label }), el('div', null, input, ' ', out));
    }
    var depositSlider = slider('deposit', 'Deposit', 100, 50000, 100, state.deposit,
      function (v) { return '$' + v.toLocaleString('en-US'); },
      function (v) { state.deposit = v; });
    var shareSlider = slider('share', 'Drop share', 1, 20, 0.5, state.dropShare * 100,
      function (v) { return v.toFixed(1) + '%'; },
      function (v) { state.dropShare = v / 100; });
    var horizonSlider = slider('horizon', 'Horizon', 4, 26, 1, state.horizon,
      function (v) { return v + ' wk'; },
      function (v) { state.horizon = v; });

    var reset = el('button', { class: 'button', type: 'button', text: 'Reset', onclick: function () {
      state.q = ''; state.verdict = 'all'; state.tier = 'all'; state.category = 'all'; state.chain = 'all';
      state.deposit = 100; state.dropShare = 0.07; state.horizon = 8; writeHash(); render();
    } });
    var csvBtn = el('button', { class: 'button', type: 'button', text: 'CSV', onclick: exportCSV });
    var jsonBtn = el('button', { class: 'button', type: 'button', text: 'JSON', onclick: exportJSON });
    var list = state.tab === 'pre-token' ? filteredRows() : DATA.live;
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSelect),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect),
      el('div', { class: 'field' }, el('label', { for: 'tier', text: 'Tier' }), tierSelect),
      el('div', { class: 'field' }, el('span', { class: 'field-label', text: 'Verdict' }), tabs),
      el('div', { class: 'field' }, el('span', { class: 'field-label', text: 'Token status' }), el('div', { class: 'tabs' }, preTab, liveTab)),
      depositSlider, shareSlider, horizonSlider,
      el('div', { class: 'field' }, el('span', { class: 'field-label', text: 'Export' }), el('div', null, csvBtn, ' ', jsonBtn, ' ', reset)),
      el('span', { class: 'count', text: list.length + ' rows shown' })
    );
  }

  /* ---------------- simple mode: top pick + cards ---------------- */
  function topPickCard(list) {
    var pick = topPick(list);
    if (!pick) return null;
    var v = shownVerdict(pick);
    return el('section', { class: 'top-pick', 'aria-label': 'Top pick' },
      el('div', null,
        el('span', { class: 'pick-kicker', text: 'Top pick · rank ' + pick.rank + ' of ' + DATA.board_size }),
        el('h2', { text: pick.name }),
        el('p', null, badge(v), ' ',
          el('span', { class: 'tag', text: pick.category + ' on ' + (pick.chains || []).join(', ') }),
          isWatchlisted(pick.slug) ? el('span', { class: 'tag', text: 'Watchlist' }) : null),
        el('p', { class: 'pick-plain', text: plainLine(pick) + ' It holds ' + fmtUsd(pick.tvl_usd) + ' of TVL and has run ' + fmtAge(pick.age_days) + ' with no token.' }),
        el('p', null, el('button', { class: 'button primary', type: 'button', text: 'See why', onclick: function () { openDetail(pick.slug); } }))
      ),
      el('div', { class: 'pick-facts' },
        el('div', null, el('span', { class: 'sub', text: 'Net per hour, after fees' }), el('div', { class: 'pick-net' }, fmtMoney(shownNetPerHour(pick), 0), el('small', { text: ' / hour' }))),
        el('div', { class: 'fact' }, el('span', { text: 'Modelled drop' }), el('b', { text: fmtMoney(shownDrop(pick), 0) })),
        el('div', { class: 'fact' }, el('span', { text: 'Fees, ' + (isDefaultScenario() ? (Math.round(pick.farm.hold_days / 7 * 10) / 10) : state.horizon) + ' weeks' }), el('b', { text: fmtMoney(shownFees(pick), 0) })),
        el('div', { class: 'fact' }, el('span', { text: 'Net of fees' }), el('b', { text: fmtMoney(shownNet(pick), 0) })),
        el('div', { class: 'fact' }, el('span', { text: 'Money at risk' }), el('b', { text: fmtMoney(isDefaultScenario() ? pick.farm.deposit_usd : state.deposit, 0) })),
        el('div', { class: 'fact' }, el('span', { text: 'Chance of a token' }), el('b', { text: Math.round(pick.token_odds * 100) + '%' }))
      )
    );
  }
  function simpleCards(list) {
    var pick = topPick(list);
    var rest = list.filter(function (r) { return !pick || r.slug !== pick.slug; });
    var wrap = el('div', { class: 'cards' });
    rest.forEach(function (r, i) {
      var v = shownVerdict(r);
      var card = el('button', {
        class: 'pick-card', type: 'button', 'data-selected': state.selected === r.slug ? 'true' : 'false',
        style: 'animation-delay:' + Math.min(i * 30, 240) + 'ms',
        onclick: function () { openDetail(r.slug); }
      },
        el('span', { class: 'pick-rank', text: String(r.rank) }),
        el('span', null,
          el('b', { text: r.name }), ' ', badge(v), ' ',
          isWatchlisted(r.slug) ? el('span', { class: 'tag', text: 'Watchlist' }) : null,
          el('span', { class: 'card-line', text: plainLine(r) })),
        el('span', { class: 'pick-net-col hide-narrow' },
          el('span', { class: 'num ' + (shownNetPerHour(r) >= 0 ? 'pos' : 'neg'), text: fmtMoney(shownNetPerHour(r), 0) + '/h' }),
          el('span', { class: 'sub', text: 'net ' + fmtMoney(shownNet(r), 0) })),
        el('span', { class: 'hide-narrow num', text: fmtUsd(r.tvl_usd) }),
        el('span', { class: 'hide-narrow sub', text: fmtAge(r.age_days) + ' · ' + Math.round(r.token_odds * 100) + '% token odds' })
      );
      wrap.appendChild(card);
    });
    return wrap;
  }

  /* ---------------- pro mode: dense table ---------------- */
  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = key === 'name' ? 1 : -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ▼' : ' ▲' }) : null
      )
    );
  }
  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another filter to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () {
          state.q = ''; state.verdict = 'all'; state.tier = 'all'; state.category = 'all'; state.chain = 'all'; writeHash(); render();
        } })
      ));
    }
    var max = 1;
    DATA.rows.forEach(function (r) { if (r.implied_value_usd > max) max = r.implied_value_usd; });
    var tbody = el('tbody');
    list.forEach(function (r) {
      var v = shownVerdict(r);
      var net = shownNet(r), perHour = shownNetPerHour(r);
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', { class: 'num', text: r.rank_lo + '–' + r.rank_hi }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') +
            (isWatchlisted(r.slug) ? ' · Watchlist' : '') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num' },
          el('span', { class: 'odds-bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.round(r.token_odds * 100) + '%' })),
          el('span', { text: Math.round(r.token_odds * 100) + '%' })),
        el('td', { class: 'num', text: fmtUsd(r.if_launches_usd) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }))),
        el('td', { class: 'num', text: fmtRange(r.range_p25, r.range_p75) }),
        el('td', null, badge(v), el('div', { class: 'num', text: fmtMoney(net, 0) }), el('div', { class: 'sub', text: fmtMoney(shownFees(r), 0) + ' fees' })),
        el('td', { class: 'num ' + (perHour >= 0 ? 'pos' : 'neg'), text: fmtMoney(perHour, 0) })
      );
      tbody.appendChild(tr);
    });
    var counts = verdictCounts(DATA.rows);
    return el('div', { class: 'panel' },
      el('div', { class: 'verify-line' },
        el('span', null, 'Filtered to ', el('b', { text: state.verdict === 'all' ? 'all verdicts' : state.verdict + ' verdict' }), ' · sorted by ', el('b', { text: state.sort === 'rank' ? 'rank' : state.sort })),
        el('span', null, 'Scenario: ', el('b', { text: isDefaultScenario() ? 'the model’s own farm size per row (deposit sized to the venue)' : '$' + state.deposit.toLocaleString('en-US') + ' deposit · ' + Math.round(state.dropShare * 1000) / 10 + '% drop share · ' + state.horizon + ' weeks' })),
        el('span', null, el('b', { text: counts.FARM + ' farm · ' + counts.MARGINAL + ' marginal · ' + counts.SKIP + ' skip' }))
      ),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('rank', '#'),
            el('th', { scope: 'col', text: 'Range' }),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            el('th', { scope: 'col', text: '7D' }),
            sortHeader('age', 'No-token age'),
            sortHeader('odds', 'Token odds'),
            el('th', { scope: 'col', text: 'If it launches' }),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'P25–P75' }),
            el('th', { scope: 'col', text: 'Verdict · Net of fees' }),
            sortHeader('net-per-hour', 'Net / hour')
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
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains || []).join(', ') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: (r.mcap_usd == null || !r.tvl_usd ? 'n/a' : (r.mcap_usd / r.tvl_usd).toFixed(2) + '×') }),
        el('td', null, el('span', { class: 'sub', text: 'trading, no implied value' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are the priced peers the pre-token rows are valued against.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7D' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Cap / TVL' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  /* ---------------- evidence panels (Pro mode) ---------------- */
  function evidencePanel() {
    var h = DATA.heldout, o = DATA.odds, rh = DATA.range_honesty, b = DATA.bootstrap;
    function looRows() {
      var terms = (h.terms || []).map(function (t) {
        var kept = t.term.indexOf('flat') === 0 ? 'baseline' : (t.kept ? 'kept' : 'tested, not kept');
        return [t.term, fmtMiss(t.loo_miss), fmtMiss(t.wf_miss), kept];
      });
      return terms.map(function (t) {
        return el('tr', null, el('td', { text: t[0] }), el('td', { class: 'num', text: t[1] }), el('td', { class: 'num', text: t[2] }), el('td', { text: t[3] }));
      });
    }
    function oddsRows() {
      var terms = [
        ['base rate of peers', (o.base_rate * 100).toFixed(1) + '% launched', o.base_brier.toFixed(3), 'baseline'],
        ['fitted odds (age cohort + category)', o.brier.toFixed(3) + ' in-sample', o.base_brier.toFixed(3), 'kept'],
        ['fitted odds, leave-one-out', (o.brier_loo === null || o.brier_loo === undefined ? '—' : o.brier_loo.toFixed(3)) + ' held-out', o.base_brier.toFixed(3), 'honest figure — each peer’s odds exclude its own record']
      ];
      return terms.map(function (t) {
        return el('tr', null, el('td', { text: t[0] }), el('td', { class: 'num', text: t[1] }), el('td', { class: 'num', text: t[2] }), el('td', { text: t[3] }));
      });
    }
    return el('section', { class: 'panel evidence' },
      el('h2', { text: 'Out-of-sample evidence' }),
      el('p', { class: 'sub', text: 'A term is kept only if it lowers the held-out miss in both tests: leave-one-out, and walk-forward (tokens listed earlier price those listed later). ' + h.loo_n + ' traded tokens for the value model; ' + o.peers + ' peers for the odds.' }),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Value if a token launches — typical miss, ' + h.loo_n + ' traded tokens.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Term, added in order' }), el('th', { scope: 'col', text: 'Leave-one-out' }), el('th', { scope: 'col', text: 'Walk-forward' }), el('th', { scope: 'col', text: 'Kept?' }))),
          el('tbody', null, looRows())
        )
      ),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token odds — Brier score (lower is better), ' + o.peers + ' peers. In-sample flatters the odds (fitted on the same peers they are scored on); the leave-one-out row is the honest figure.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Term, added in order' }), el('th', { scope: 'col', text: 'Brier score' }), el('th', { scope: 'col', text: 'Base-rate Brier' }), el('th', { scope: 'col', text: 'Note' }))),
          el('tbody', null, oddsRows())
        )
      ),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Is the printed range honest? Share of real caps inside the range.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Share of real caps' }), el('th', { scope: 'col', text: 'Leave-one-out' }), el('th', { scope: 'col', text: 'Walk-forward' }))),
          el('tbody', null,
            el('tr', null, el('td', { text: 'inside P25–P75, stated 50%' }), el('td', { class: 'num', text: fmtShare(rh.p25_75_loo) }), el('td', { class: 'num', text: fmtShare(rh.p25_75_wf) })),
            el('tr', null, el('td', { text: 'inside P10–P90, stated 80%' }), el('td', { class: 'num', text: fmtShare(rh.p10_90_loo) }), el('td', { class: 'num', text: fmtShare(rh.p10_90_wf) }))
          )
        )
      ),
      el('p', { class: 'sub', text: 'Fitted, ' + b.refits + ' bootstrap refits (seed ' + b.seed + '). Reading it: day growth and age can fail to price a token and still help tell which peers record a token, so they enter through the odds. The page never says a token will launch.' })
    );
  }
  function robustnessPanel() {
    var perm = DATA.name_blind || { rows: 0, values_unchanged: 0 };
    var rows = (DATA.sensitivity || []).map(function (s) {
      return el('tr', null,
        el('td', { text: s.scenario }),
        el('td', { class: 'num', text: s.rho.toFixed(4) }),
        el('td', { class: 'num', text: s.top10_kept + ' of 10' })
      );
    });
    return el('section', { class: 'panel robustness' },
      el('h2', { text: 'Does the ranking depend on names or on one weight?' }),
      el('p', { class: 'sub', text: 'Two checks, both recomputed from the snapshot. First, the permutation test: every slug was shuffled and the model re-run under a name that is not its own — ' + perm.values_unchanged + ' of ' + perm.rows + ' implied values stayed the same. The model never reads a name. Second, the weights table: each weight moved 20% either way, and the ranking barely moves.' }),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Weights sensitivity: rank correlation (Spearman) and top-10 stability when one weight moves 20%.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Weight moved' }), el('th', { scope: 'col', text: 'Rank correlation' }), el('th', { scope: 'col', text: 'Top kept' }))),
          el('tbody', null, rows)
        )
      )
    );
  }
  function coveragePanel() {
    var cov = coverageAgainstManifest();
    var onBoard = {};
    DATA.rows.forEach(function (r) { onBoard[r.slug] = true; });
    var liveSlugs = {};
    (DATA.live || []).forEach(function (r) { liveSlugs[r.slug] = true; });
    var liveView = (DATA.watchlist || []).filter(function (s) { return !onBoard[s] && liveSlugs[s]; });
    return el('section', { class: 'panel coverage' },
      el('h2', { text: 'Watchlist coverage, checked against the manifest' }),
      el('p', { class: 'sub', text: 'The expected watchlist lives in its own file, manifest.json, kept beside the data. The panel counts how many of its slugs the board carries, verifies the list has not changed, and names any slug that is missing.' }),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Expected on the watchlist' }), el('b', { text: String(cov.expected) })),
        el('div', { class: 'fact' }, el('span', { text: 'Covered by the board' }), el('b', { text: String(cov.covered) })),
        el('div', { class: 'fact' }, el('span', { text: 'Missing slugs' }), el('b', { text: String(cov.missing.length) })),
        el('div', { class: 'fact' }, el('span', { text: 'Manifest intact' }), el('b', { text: cov.intact ? 'yes' : 'NO — list changed' }))
      ),
      cov.missing.length
        ? el('p', { class: 'sub', html: 'Missing by name: ' + cov.missing.map(function (s) { return '<span class="missing-slug">' + s + '</span>'; }).join(', ') })
        : el('p', { class: 'sub', html: '<span class="ok-text">No watchlist slug is missing</span> — every expected protocol is on the board.' }),
      liveView.length
        ? el('p', { class: 'sub', html: 'On the live view, not the board: ' + liveView.map(function (s) { return '<span class="missing-slug">' + s + '</span>'; }).join(', ') + ' — these already have a token, so they are priced in the live-token table, not ranked as pre-token farms.' })
        : null
    );
  }
  function modelPanel() {
    var m = DATA.model;
    var f = DATA.fitted || { flat_log_ratio: 0, peers: 0, terms: [] };
    var flatMult = Math.exp(f.flat_log_ratio);
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd × fitted_multiple × growth × maturity × breadth ) × token_odds'
      ),
      el('p', { class: 'sub', text: 'TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed, the best record of how long it has run with no token. The fitted multiple starts from the flat median log-ratio (×' + flatMult.toFixed(2) + ' across ' + f.peers + ' tokenised peers) and is adjusted per row by the kept terms' + (f.terms.length ? ': ' + f.terms.join(', ') + '. Each row’s own fitted multiple is shown in its detail panel — the flat median alone is not the multiple any row is priced at.' : '. No extra term survived both held-out tests, so the flat median is used as-is.') + ' The category multiple is that category’s own live-token peers’ median market-cap-to-TVL ratio — not one global multiple for every category. The printed P25–P75 / P10–P90 ranges are widened to the model’s own held-out error (the leave-one-out residuals): the bootstrap refit spread alone is far narrower than how wrong the model actually is, so the conformal width is the floor. Token odds are the peers’ record: of ' + DATA.odds.peers + ' peers, ' + Math.round(DATA.odds.base_rate * 100) + '% record a token. The farm sizes its deposit to the venue — 0.05% of TVL, $50–$2,000 — and the verdict bar (T-bill + $25 an hour) is judged on that capital; the old flat $50–$250 tiers could never clear the bar on any row, so the deposit rule was changed and the bar was not. The page never says a token will launch.' })
    );
  }
  function provenancePanel() {
    var m = DATA.model;
    var f = DATA.fitted || { flat_log_ratio: 0, peers: 0, terms: [] };
    var flatMult = Math.exp(f.flat_log_ratio);
    var compRows = Object.keys(COMPS.by_category).sort().map(function (cat) {
      var entry = COMPS.by_category[cat];
      return el('tr', null,
        el('td', { text: cat }),
        el('td', { class: 'num', text: entry.multiple.toFixed(4) }),
        el('td', { class: 'num', text: String(entry.peers) })
      );
    });
    return el('section', { class: 'panel provenance' },
      el('h2', { text: 'Where every constant comes from' }),
      el('p', { class: 'sub', text: 'No constant is a guess. Each one is derived from the snapshot at build time, and the derivation is written next to it.' }),
      el('ul', { class: 'prov-list' },
        el('li', null, el('b', { text: 'Base multiple ' + m.base_multiple }), ' — the house fallback when a fitted multiple is missing or out of range.'),
        el('li', null, el('b', { text: 'Flat median ×' + flatMult.toFixed(2) }), ' — the median log-ratio of ' + f.peers + ' tokenised peers; the starting point for the fitted multiple' + (f.terms.length ? ', adjusted per row by the kept terms: ' + f.terms.join(', ') + '.' : '. No extra term survived both held-out tests, so the flat median is used as-is.')),
        el('li', null, el('b', { text: 'Category multiple' }), ' — each category’s own live-token peers’ median market-cap-to-TVL ratio (table below); categories with no live peer use the global median.'),
        el('li', null, el('b', { text: 'Growth weight ' + m.growth_weight }), ' — the 7-day growth term is capped at ' + m.growth_floor + '% to +' + m.growth_cap + '% before it is weighted, so one hot week cannot carry a row.'),
        el('li', null, el('b', { text: 'Maturity ' + m.maturity_floor + ' + ' + m.maturity_range + ' over ' + m.maturity_days + ' days' }), ' — a protocol earns its full maturity weight only after ' + m.maturity_days + ' days with no token; a missing listing date uses ' + m.unknown_age_days + ' days.'),
        el('li', null, el('b', { text: 'Chain breadth +' + m.breadth_per_chain + ' per extra chain, up to ' + m.breadth_max_chains }), ' — each extra chain the TVL sits on adds ' + m.breadth_per_chain + ' to the multiplier, capped at ' + m.breadth_max_chains + ' chains.'),
        el('li', null, el('b', { text: 'Floor ' + fmtUsd(DATA.floor_usd) }), ' — the watchlist is every protocol with at least that much TVL and no token on record, counted from the snapshot itself.')
      ),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Category multiples and the live peers each one is derived from.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Multiple' }), el('th', { scope: 'col', text: 'Live peers' }))),
          el('tbody', null, compRows)
        )
      )
    );
  }

  /* ---------------- detail panel: sticky, side-by-side, not a modal ---------------- */
  var panel = el('aside', { class: 'detail-panel', id: 'detail', 'aria-labelledby': 'detail-title' });
  function closeDetail() { state.selected = null; writeHash(); render(); }
  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    render();
    var target = document.getElementById('detail');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function fillDetail(row) {
    var v = shownVerdict(row);
    var net = shownNet(row), perHour = shownNetPerHour(row), fees = shownFees(row), drop = shownDrop(row), hours = shownHours(row);
    /* At the default scenario the numbers shown are the model's own farm
       numbers, so the deposit, hold and T-bill shown must be the model's —
       not the slider's $100 / 8 weeks. When a slider moves, the live
       scenario takes over. */
    var dispDeposit = isDefaultScenario() ? row.farm.deposit_usd : state.deposit;
    var dispHoldDays = isDefaultScenario() ? row.farm.hold_days : state.horizon * 7;
    var dispHorizon = isDefaultScenario() ? Math.round(row.farm.hold_days / 7 * 10) / 10 : state.horizon;
    var tbill = isDefaultScenario() ? row.farm.tbill_usd : tbillOf();
    var comp = compFor(row.category);
    var base = row.tvl_usd * comp;
    var combined = base > 0 ? row.if_launches_usd / base : 0;
    var steps = row.farm_steps || [];
    var stepFeeTotal = 0, stepMinTotal = 0;
    steps.forEach(function (s) { stepFeeTotal += s.cost_usd || 0; stepMinTotal += s.minutes || 0; });
    var exit = row.exit || { breakeven_usd: fees, worst_case_usd: state.deposit + fees, tvl_floor_usd: Math.floor(row.tvl_usd / 2), exits: [] };

    panel.textContent = '';
    panel.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: '#' + row.rank + ' of ' + DATA.board_size + ' by implied value · rank ' + row.rank_lo + '–' + row.rank_hi + ' across ' + DATA.bootstrap.refits + ' bootstrap refits' }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains || []).join(', ') + (isWatchlisted(row.slug) ? ' · Watchlist' : ' · Early') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { closeDetail(); } })
    ));
    panel.appendChild(el('div', { style: 'margin-top:12px' }, badge(v)));
    panel.appendChild(el('p', { class: 'sub', text: plainLine(row) }));

    /* How the figure is made */
    panel.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'How the figure is made' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL · snapshot ' + (DATA.as_of || '') }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Base multiple · ' + (row.category || 'Other') + ' peers ×' + comp.toFixed(2) }), el('b', { class: 'num', text: fmtUsd(base) })),
        el('div', null, el('span', { text: 'Size curve + category effect (combined, fitted)' }), el('b', { class: 'num', text: '×' + combined.toFixed(2) })),
        el('div', null, el('span', { text: '= Value if a token launches' }), el('b', { class: 'num', text: fmtUsd(row.if_launches_usd) })),
        el('div', null, el('span', { text: 'Token odds · ' + Math.round(DATA.odds.base_rate * 100) + '% of peers record a token' }), el('b', { class: 'num', text: '×' + row.token_odds.toFixed(2) })),
        el('div', null, el('span', { text: '= Implied value (a model estimate)' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Likely range P25–P75' }), el('b', { class: 'num', text: fmtRange(row.range_p25, row.range_p75) })),
        el('div', null, el('span', { text: 'Wide range P10–P90' }), el('b', { class: 'num', text: fmtRange(row.range_p10, row.range_p90) })),
        el('div', null, el('span', { text: 'Rank across bootstrap refits' }), el('b', { class: 'num', text: '#' + row.rank_lo + '–' + row.rank_hi }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. Fitted multiple ×' + row.fitted_multiple.toFixed(2) + ' (base multiple ' + DATA.model.base_multiple + ' as fallback). This is an estimate, not a price — and it never says a token will launch.' })
    ));
    /* Venue live data: funding, open interest, fees — or "not reported". */
    var liveNote = 'Funding and open interest are only reported where a public feed exists (CoinGecko derivatives: GMX Solana and Phoenix). Drift’s API is unreachable from this build machine, Zeta is blocked by Cloudflare, Jupiter’s stats endpoint 404s, and DeFiLlama’s derivatives overview is paywalled — so most venues report neither. Fees come from DeFiLlama dailyFees where the venue has that dimension (11 of 49); Drift, FlashTrade and Adrena return a record with no 24h total, and Mango V4 is not found there at all.';
    panel.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Venue live data' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Funding rate (8h)' }), el('b', { class: 'num', text: row.funding_rate_pct_8h === null || row.funding_rate_pct_8h === undefined ? 'not reported' : (row.funding_rate_pct_8h >= 0 ? '+' : '') + row.funding_rate_pct_8h.toFixed(4) + '%/8h' })),
        el('div', null, el('span', { text: 'Open interest' }), el('b', { class: 'num', text: row.open_interest_usd === null || row.open_interest_usd === undefined ? 'not reported' : fmtUsd(row.open_interest_usd) })),
        el('div', null, el('span', { text: 'Fees, last 24h' }), el('b', { class: 'num', text: row.fees_24h_usd === null || row.fees_24h_usd === undefined ? 'not reported' : fmtUsd(row.fees_24h_usd) }))
      ),
      el('p', { class: 'sub', text: liveNote })
    ));

    /* Farm verdict */
    var verdictText = v === 'FARM'
      ? 'FARM: ' + fmtMoney(dispDeposit, 0) + ' for ' + dispHorizon + ' weeks buys a modelled drop of ' + fmtMoney(drop, 0) + ' for ' + fmtMoney(fees, 0) + ' of fees and ' + hours.toFixed(1) + ' h of work, a net of ' + fmtMoney(net, 0) + ' (' + fmtMoney(perHour, 0) + ' an hour) against ' + fmtMoney(tbill, 0) + ' from the same money in a 4% T-bill. Fees are covered while the drop share stays above ' + (fees / Math.max(1, row.implied_value_usd * (dispDeposit / row.tvl_usd)) * 100).toFixed(1) + '%.'
      : v === 'MARGINAL'
        ? 'MARGINAL: the modelled drop of ' + fmtMoney(drop, 0) + ' barely covers ' + fmtMoney(fees, 0) + ' of fees over ' + hours.toFixed(1) + ' h — a net of ' + fmtMoney(net, 0) + ' (' + fmtMoney(perHour, 0) + ' an hour), below the $25-an-hour bar.'
        : 'SKIP: fees of ' + fmtMoney(fees, 0) + ' eat the whole modelled drop of ' + fmtMoney(drop, 0) + ' — a net of ' + fmtMoney(net, 0) + '. Do not farm this one at this deposit and drop share.';
    panel.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm verdict' }),
      el('p', { class: 'sub', text: verdictText }),
      el('div', { class: 'verdict-grid' },
        el('div', { class: 'verdict-cell' }, el('span', { class: 'sub', text: 'At risk' }), el('span', { class: 'num', text: fmtMoney(dispDeposit, 0) })),
        el('div', { class: 'verdict-cell' }, el('span', { class: 'sub', text: 'Fees, ' + dispHorizon + ' weeks' }), el('span', { class: 'num', text: fmtMoney(fees, 0) })),
        el('div', { class: 'verdict-cell' }, el('span', { class: 'sub', text: 'Modelled drop' }), el('span', { class: 'num', text: fmtMoney(drop, 0) })),
        el('div', { class: 'verdict-cell' }, el('span', { class: 'sub', text: 'Net of fees' }), el('span', { class: 'num ' + (net >= 0 ? 'pos' : 'neg'), text: fmtMoney(net, 0) })),
        el('div', { class: 'verdict-cell' }, el('span', { class: 'sub', text: 'Hands-on' }), el('span', { class: 'num', text: hours.toFixed(1) + ' h' })),
        el('div', { class: 'verdict-cell' }, el('span', { class: 'sub', text: 'Net per hour' }), el('span', { class: 'num ' + (perHour >= 0 ? 'pos' : 'neg'), text: fmtMoney(perHour, 0) }))
      ),
      el('div', { class: 'bench' },
        el('div', null, el('span', { text: 'Same ' + fmtMoney(dispDeposit, 0) + ' in a 4% T-bill, ' + dispHorizon + ' weeks' }), el('b', { text: fmtMoney(tbill, 0) })),
        el('div', null, el('span', { text: 'Modelled drop if a token launches (before odds)' }), el('b', { text: fmtMoney(drop / row.token_odds, 0) })),
        el('div', null, el('span', { text: 'Fees covered above token odds of' }), el('b', { text: Math.round(DATA.odds.base_rate * 100) + '% base rate' })),
        el('div', null, el('span', { text: 'Exit if TVL falls below' }), el('b', { text: fmtUsd(exit.tvl_floor_usd) }))
      ),
      el('p', { class: 'sub', text: 'Breakeven is the sunk fees, ' + fmtMoney(fees, 0) + ' — the deposit comes back if the position unwinds cleanly. The worst case is the whole outlay lost, ' + fmtMoney(dispDeposit + fees, 0) + ', if the protocol fails.' }),
      el('ul', { class: 'prov-list' }, (exit.exits || []).map(function (x) { return el('li', { text: x }); }))
    ));

    /* Farm plan — 10 steps */
    panel.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan — 10 steps' }),
      el('p', { class: 'sub', text: 'Cost and time at a ' + fmtMoney(dispDeposit, 0) + ' deposit.' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        return el('li', null,
          el('b', { text: s.title }),
          el('span', { class: 'step-text', text: s.text }),
          el('span', { class: 'cost', text: 'Cost: ' + fmtMoney(s.cost_usd, 0) + (s.cost_usd === 0 ? ' (free)' : '') + '. Time: ' + s.minutes + ' min.' }));
      })),
      el('p', { class: 'totals' }, 'Plan total: ', el('b', { text: fmtMoney(stepFeeTotal, 0) + ' in step fees as listed' }), ', ', el('b', { text: stepMinTotal + ' minutes hands-on' }), ', hold ', el('b', { text: dispHoldDays + ' days' }), ', ', el('b', { text: fmtMoney(dispDeposit, 0) + ' capital at risk' }), '.')
    ));

    /* Nearest priced peers */
    var peerRows = (row.nearest_peers || []).map(function (p) {
      return el('tr', null,
        el('td', { text: p.name }),
        el('td', { text: p.category }),
        el('td', { class: 'num', text: fmtUsd(p.tvl_usd) }),
        el('td', { class: 'num', text: fmtUsd(p.mcap_usd) }),
        el('td', { class: 'num', text: '×' + p.multiple.toFixed(2) }),
        el('td', { class: 'num', text: '×' + p.heldout_multiple.toFixed(2) })
      );
    });
    panel.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Nearest priced peers — their tokens trade' }),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Token' }), el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Cap / TVL' }), el('th', { scope: 'col', text: 'Cap × held-out model' }))),
          el('tbody', null, peerRows)
        )
      ),
      el('p', { class: 'sub', text: 'These are the live-token peers the category multiple is built from. Their caps are facts; the model multiple is what the model would have priced them at, held out.' })
    ));
  }

  /* ---------------- render ---------------- */
  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell view-swap' });
    shell.appendChild(header());
    shell.appendChild(lede());
    if (state.mode === 'pro') {
      shell.appendChild(kpiStrip());
      shell.appendChild(accountingBar());
    }
    shell.appendChild(controls());
    if (state.tab === 'pre-token') {
      var layout = el('div', { class: 'board-layout' });
      var boardSide = el('div', null);
      if (state.mode === 'simple') {
        var list = sortedRows(filteredRows());
        var pick = topPickCard(list);
        if (list.length === 0) {
          boardSide.appendChild(el('div', { class: 'panel' }, el('div', { class: 'empty' },
            el('h2', { text: 'No protocol matches that filter' }),
            el('p', { text: 'Clear the search or pick another filter to see the board again.' }),
            el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () {
              state.q = ''; state.verdict = 'all'; state.tier = 'all'; state.category = 'all'; state.chain = 'all'; writeHash(); render();
            } })
          )));
        } else {
          if (pick) boardSide.appendChild(pick);
          boardSide.appendChild(simpleCards(list));
        }
      } else {
        boardSide.appendChild(boardTable());
      }
      layout.appendChild(boardSide);
      if (state.selected) {
        var row = DATA.rows.filter(function (r) { return r.slug === state.selected; })[0];
        if (row) fillDetail(row);
        else { panel.textContent = ''; state.selected = null; }
      } else {
        panel.textContent = '';
        panel.appendChild(el('div', { class: 'detail-head' },
          el('div', null,
            el('span', { class: 'brand-name', text: 'Detail' }),
            el('h2', { id: 'detail-title', text: 'Select a row' }),
            el('p', { class: 'sub', text: 'Click a protocol on the board to see how its number is made, its farm verdict, its 10-step plan and its nearest priced peers — here, beside the board.' })
          )
        ));
      }
      layout.appendChild(panel);
      shell.appendChild(layout);
      shell.appendChild(coveragePanel());
      if (state.mode === 'pro') {
        shell.appendChild(evidencePanel());
        shell.appendChild(robustnessPanel());
        shell.appendChild(modelPanel());
        shell.appendChild(provenancePanel());
      }
    } else {
      shell.appendChild(liveTable());
      shell.appendChild(coveragePanel());
    }
    shell.appendChild(el('footer', { class: 'foot' },
      el('span', { text: 'Pena — Solana Perps Radar · ' + DATA.model_version + ' model · snapshot ' + DATA.as_of + ' · all figures from data.js, no network.' }),
      el('span', { text: 'Implied value is a model estimate, not a price, and never a promise that a token will launch. Farming risks the deposit; the worst case is losing it all.' })
    ));
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.selected) closeDetail();
  });
})();
