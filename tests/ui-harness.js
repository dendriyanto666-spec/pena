// Minimal DOM shim to execute the radar app in Node and drive it like a user.
// Not part of the shipped app; lives in /tmp only.
'use strict';
const fs = require('fs');
const vm = require('vm');

function matchCompound(node, sel) {
  // supports: tag, .class, #id, [attr], [attr="val"] combined, e.g. button.tab-farm
  let rest = sel, tag = null, cls = null, id = null, attr = null, attrVal = undefined;
  const mTag = rest.match(/^([a-zA-Z][a-zA-Z0-9]*)/);
  if (mTag) { tag = mTag[1].toUpperCase(); rest = rest.slice(mTag[0].length); }
  const mCls = rest.match(/^\.([a-zA-Z0-9_-]+)/);
  if (mCls) { cls = mCls[1]; rest = rest.slice(mCls[0].length); }
  const mId = rest.match(/^#([a-zA-Z0-9_-]+)/);
  if (mId) { id = mId[1]; rest = rest.slice(mId[0].length); }
  const mAttr = rest.match(/^\[([a-zA-Z0-9_-]+)(="([^"]*)")?\]/);
  if (mAttr) { attr = mAttr[1]; attrVal = mAttr[3]; rest = rest.slice(mAttr[0].length); }
  if (rest !== '') return false;
  if (tag && node.tagName !== tag) return false;
  if (cls && !(node.className || '').split(/\s+/).includes(cls)) return false;
  if (id && node.attrs.id !== id) return false;
  if (attr) {
    const v = node.attrs[attr];
    if (v === undefined) return false;
    if (attrVal !== undefined && v !== attrVal) return false;
  }
  return true;
}

class El {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this._doc = doc;
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this._text = '';
    this.className = '';
    this.value = '';
    this.checked = false;
    this.parentNode = null;
    this.selectionStart = 0;
    this.selectionEnd = 0;
  }
  set textContent(v) { this.children = []; this._text = String(v); }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  set innerHTML(v) { this.children = []; this._text = String(v); }
  get innerHTML() { return this._text; }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'id') this._doc._byId[v] = this;
    if (k === 'class') this.className = String(v);
    if (k === 'value') this.value = String(v);
  }
  getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  appendChild(c) { this.children.push(c); c.parentNode = this; return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; }
  click() { this.dispatch({ type: 'click', target: this, preventDefault() {} }); }
  dispatch(e) { (this.listeners[e.type] || []).forEach(f => f.call(this, e)); }
  focus() { this._doc.activeElement = this; }
  scrollIntoView() {}
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  querySelectorAll(sel) {
    const parts = sel.trim().split(/\s+/);
    let current = [this];
    for (const part of parts) {
      const next = [];
      for (const root of current) {
        (function walk(n) {
          for (const c of n.children) {
            if (matchCompound(c, part)) next.push(c);
            walk(c);
          }
        })(root);
      }
      current = next;
    }
    return current;
  }
  querySelector(sel) { const r = this.querySelectorAll(sel); return r[0] || null; }
}

const byId = {};
const body = null;
const doc = {
  _byId: byId,
  activeElement: null,
  createElement(tag) { return new El(tag, doc); },
  createTextNode(t) { const n = new El('#text', doc); n._text = String(t); return n; },
  getElementById(id) { return byId[id] || null; },
  addEventListener() {},
  body: null,
  querySelectorAll(sel) { return doc.body.querySelectorAll(sel); },
};
doc.body = new El('body', doc);

const capturedBlobs = [];
const sandbox = {
  console,
  document: doc,
  window: null,
  location: { hash: '', pathname: '/index.html', search: '' },
  history: { replaceState() {} },
  URLSearchParams,
  Blob,
  URL: { createObjectURL(b) { capturedBlobs.push(b); return 'blob:x'; }, revokeObjectURL() {} },
  Intl,
  setTimeout,
};
sandbox.window = sandbox;
sandbox.window.location = sandbox.location;
sandbox.window.history = sandbox.history;
sandbox.window.addEventListener = () => {};
// main#board
const main = new El('main', doc);
main.setAttribute('id', 'board');
doc.body.appendChild(main);

vm.createContext(sandbox);
function run(file) {
  const code = fs.readFileSync(file, 'utf8');
  vm.runInContext(code, sandbox, { filename: file });
}

const WEB = '/home/hatch/workspace/solana-perps-pred/token-radar-solana/web/';
run(WEB + 'data.js');
run(WEB + 'app.js');

const assert = require('assert');
const text = () => doc.body.textContent;
function count(sel) { return doc.body.querySelectorAll(sel).length; }
function boardRowCount() {
  const t = doc.body.querySelectorAll('table').find(tb => tb.textContent.includes('Pre-token protocols, strongest implied value first'));
  return t ? t.querySelectorAll('tbody tr').length : -1;
}
function findButton(label) {
  return doc.body.querySelectorAll('button').find(b => (b.textContent || '').trim() === label);
}
function findTab(label) {
  return doc.body.querySelectorAll('button').find(b => (b.textContent || '').trim().startsWith(label));
}

(async () => {
  try {
    // 1. Simple mode default: top pick + cards
    // The top pick is the FARM row with the highest net per hour (the same
    // rule the web app and the bot use) — computed from the data, not
    // hardcoded, so it stays right when a re-fetch moves the numbers.
    var farmRows = sandbox.RADAR.rows.filter(function (r) { return r.verdict === 'FARM'; });
    var pool = farmRows.length ? farmRows : sandbox.RADAR.rows;
    var expectedTop = pool.slice().sort(function (a, b) { return b.net_per_hour_usd - a.net_per_hour_usd; })[0];
    assert.ok(text().includes('Which Solana perps are worth farming?'), 'simple lede');
    assert.strictEqual(count('.top-pick'), 1, 'one top pick');
    assert.ok(text().includes(expectedTop.name), 'top pick is ' + expectedTop.name + ' (highest net/hour among FARM)');
    assert.ok(text().includes('Worth trying first'), 'top pick plain line (FARM)');
    assert.ok(text().includes('Worth a look, but the payoff is thin'), 'a MARGINAL card plain line');
    assert.strictEqual(count('.pick-card'), 16, '16 remaining cards');
    assert.ok(text().includes('adrena-protocol'), 'coverage names missing slug adrena-protocol');
    assert.ok(text().includes('Manifest intact'), 'coverage panel present in simple mode');
    console.log('PASS simple mode: top pick ' + expectedTop.name + ' + 16 cards + coverage names adrena-protocol');

    // 2. Open detail from a card
    const card = doc.body.querySelectorAll('.pick-card')[0];
    card.click();
    assert.ok(text().includes('How the figure is made'), 'detail: how figure is made');
    assert.ok(text().includes('Farm plan'), 'detail: farm plan');
    assert.strictEqual(count('.steps li'), 10, '10 farm steps');
    assert.ok(text().includes('Nearest priced peers'), 'detail: peers');
    assert.ok(text().includes('Jupiter Perpetual Exchange'), 'detail: peer Jupiter Perpetual Exchange');
    assert.ok(text().includes('P25'), 'detail: ranges');
    assert.ok(text().includes('bootstrap'), 'detail: bootstrap rank range');
    assert.ok(text().includes('Venue live data'), 'detail: venue live data section');
    // The first card is Phoenix, which HAS funding/OI from CoinGecko — open
    // BULK (rank 3, no feed) and confirm the gap is shown honestly.
    const bulkCard = doc.body.querySelectorAll('.pick-card').find((c) => (c.textContent || '').includes('BULK'));
    assert.ok(bulkCard, 'BULK card exists');
    bulkCard.click();
    assert.ok(text().includes('Venue live data'), 'detail BULK: venue live data section');
    assert.ok(text().includes('not reported'), 'detail BULK: funding/OI shown as not reported where the feed is missing');
    console.log('PASS detail panel: how-made + 10 steps + peers + ranges + bootstrap + venue live data');

    // 3. Mode Pro: KPI strip, accounting, full table
    findButton('Mode Pro').click();
    assert.strictEqual(count('.kpi'), 6, '6 KPI cards');
    assert.ok(text().includes('Out-of-sample miss'), 'KPI strip');
    assert.ok(text().includes('Protocol accounting'), 'accounting bar');
    assert.strictEqual(boardRowCount(), 17, 'pro table has 17 rows');
    assert.ok(text().includes('Out-of-sample evidence'), 'evidence panel');
    assert.ok(text().includes('Does the ranking depend on names'), 'robustness panel');
    assert.ok(text().includes('Where every constant comes from'), 'provenance panel');
    assert.ok(text().includes('How implied value is computed'), 'model panel');
    assert.ok(text().includes('Token odds'), 'odds table');
    assert.ok(text().includes('Brier'), 'Brier shown');
    assert.ok(text().includes('200'), 'bootstrap 200 refits shown');
    console.log('PASS pro mode: 6 KPIs + accounting + 17-row table + evidence/robustness/model/provenance');

    // 4. Verdict tab filter: Farm -> the FARM rows (deposit sized to TVL builds FARM verdicts)
    findTab('Farm').click();
    var farmCount = sandbox.RADAR.rows.filter(function (r) { return r.verdict === 'FARM'; }).length;
    assert.ok(farmCount > 0, 'real data has FARM rows');
    assert.strictEqual(boardRowCount(), farmCount, 'Farm tab -> ' + farmCount + ' FARM rows');
    assert.ok(!text().includes('No protocol matches that filter'), 'Farm tab has rows, no empty state');
    console.log('PASS verdict filter Farm -> ' + farmCount + ' rows (FARM verdicts exist)');

    // 5. Search filter
    findTab('All').click();
    const q = doc.getElementById('q');
    q.value = 'phoenix';
    q.dispatch({ type: 'input', target: q });
    assert.strictEqual(boardRowCount(), 1, 'search phoenix -> 1 row');
    assert.strictEqual(doc.getElementById('q').value, 'phoenix', 'search keeps value after re-render');
    console.log('PASS search "phoenix" -> 1 row, focus/value preserved');

    // 6. Tier filter: reset search, pick Early
    q.value = '';
    q.dispatch({ type: 'input', target: q });
    const tier = doc.getElementById('tier');
    tier.value = 'early';
    tier.dispatch({ type: 'change', target: tier });
    assert.strictEqual(boardRowCount(), 8, 'Early tier -> 8 rows');
    console.log('PASS tier filter Early -> 8 rows');

    // 7. Sliders re-price: deposit 1000 -> top FARM net/hour drops; check scenario text updates
    tier.value = 'all';
    tier.dispatch({ type: 'change', target: tier });
    const dep = doc.getElementById('deposit');
    dep.value = '1000';
    dep.dispatch({ type: 'input', target: dep });
    dep.dispatch({ type: 'change', target: dep });
    assert.ok(text().includes('$1,000 deposit'), 'scenario line shows $1,000 deposit');
    console.log('PASS deposit slider re-prices scenario');

    // 8. Export CSV + JSON capture
    capturedBlobs.length = 0;
    findButton('CSV').click();
    assert.strictEqual(capturedBlobs.length, 1, 'CSV blob produced');
    const csv = await capturedBlobs[0].text();
    assert.ok(csv.startsWith('slug,name,category'), 'CSV header');
    assert.ok(csv.includes('net_per_hour_usd'), 'CSV has net_per_hour_usd');
    assert.strictEqual(csv.trim().split('\n').length, 18, 'CSV header + 17 rows');
    capturedBlobs.length = 0;
    findButton('JSON').click();
    const js = JSON.parse(await capturedBlobs[0].text());
    assert.strictEqual(js.rows.length, 17, 'JSON has 17 rows');
    assert.strictEqual(js.rows[0].farm_steps.length, 10, 'JSON row has 10 farm steps');
    console.log('PASS export CSV (17 rows) + JSON (17 rows, 10 steps each)');

    // 9. Live tab
    findTab('Live token').click();
    assert.ok(text().includes('Jupiter Perpetual Exchange'), 'live tab shows Jupiter Perpetual Exchange');
    assert.ok(text().includes('Drift'), 'live tab shows Drift');
    assert.ok(text().includes('n/a'), 'live table shows n/a for zero-TVL cap/TVL');
    console.log('PASS live-token tab');

    // 10. Back to simple, no-console-error run completed
    findTab('Pre-token').click();
    findButton('Pro mode: on').click();
    assert.strictEqual(count('.top-pick'), 1, 'back to simple mode');
    console.log('PASS mode toggle back to simple');
    // 11. Real-data guards: no Infinity/NaN anywhere, live Cap/TVL guard
    assert.ok(!text().includes('Infinity'), 'no Infinity in rendered text');
    assert.ok(!text().includes('NaN'), 'no NaN in rendered text');
    console.log('PASS real-data guards: no Infinity/NaN anywhere');
    console.log('ALL CHECKS PASSED');
  } catch (e) {
    console.error('FAIL:', e.message);
    process.exit(1);
  }
})();
