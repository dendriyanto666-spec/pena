// Tests for the Solana Perps Radar model. Run: node --test tests/model.test.ts
// (Node 24, standard library only — no test framework dependency.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BOOTSTRAP_REFITS,
  boardIssue,
  bootstrapRefits,
  buildBoard,
  buildCategoryComps,
  buildManifest,
  buildOdds,
  buildRadar,
  coverageAgainstManifest,
  coverageOf,
  farmSteps,
  farmTotals,
  fitPeers,
  looEval,
  looResidualQuantiles,
  parsePeers,
  parseSnapshot,
  permutationCheck,
  rangeHonesty,
  selectTerms,
  sensitivityTable,
  tokenisedPeers,
  verifyBoard,
  walkForwardEval,
  MODEL,
} from '../lib/model.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..');
const snapshot = parseSnapshot(readFileSync(join(root, 'data', 'fixture-snapshot.json'), 'utf8'));

test('ranking: ranks 1..n, implied values strictly descending', () => {
  const board = buildBoard(snapshot);
  assert.equal(board.length, snapshot.watchlist.length);
  board.forEach((row, i) => assert.equal(row.rank, i + 1));
  for (let i = 1; i < board.length; i++) {
    assert.ok(board[i]!.implied_value_usd <= board[i - 1]!.implied_value_usd, `row ${i + 1} outranks row ${i}`);
  }
  assert.ok(board[0]!.implied_value_usd > board[board.length - 1]!.implied_value_usd);
});

test('coverage: 100% of the watchlist, no missing slugs named', () => {
  const board = buildBoard(snapshot);
  const cov = coverageOf(board, snapshot);
  assert.equal(cov.missing, 0);
  assert.deepEqual(cov.missing_slugs, []);
  assert.equal(cov.covered, cov.watchlist_size);
  const manifest = buildManifest(snapshot);
  const against = coverageAgainstManifest(board, manifest);
  assert.equal(against.missing, 0);
  assert.equal(against.manifest_intact, true);
});

test('recomputation: every row verifies against its own figures', () => {
  const board = buildBoard(snapshot);
  const check = verifyBoard(board, MODEL);
  assert.equal(check.mismatches, 0, `max deviation ${check.max_deviation_pct}%`);
  assert.equal(check.verified, check.total);
});

test('permutation: shuffling slugs changes no implied value', () => {
  const check = permutationCheck(snapshot);
  assert.equal(check.values_changed, 0);
  assert.equal(check.values_unchanged, check.rows);
});

test('sensitivity: ±20% table computed, rho inside [-1, 1]', () => {
  const table = sensitivityTable(snapshot);
  assert.equal(table.length, 8);
  for (const row of table) {
    assert.ok(row.rho >= -1 && row.rho <= 1, `${row.scenario} rho ${row.rho}`);
    assert.ok(row.top10_kept >= 0 && row.top10_kept <= 10);
  }
});

test('held-out: LOO and walk-forward run and report vs the flat baseline', () => {
  const { heldout, fitted } = selectTerms(snapshot);
  assert.equal(heldout.peers, tokenisedPeers(snapshot).length);
  assert.ok(heldout.peers >= 3, 'fixture must carry >= 3 tokenised peers');
  assert.ok(heldout.loo_miss !== null && heldout.loo_miss >= 1);
  assert.ok(heldout.walkforward_miss !== null && heldout.walkforward_miss >= 1);
  assert.ok(heldout.flat_loo !== null && heldout.flat_wf !== null);
  assert.equal(heldout.terms[0]!.term, 'flat median multiple');
  assert.equal(heldout.terms.length, 6); // flat + 5 candidate terms
  // A kept term must have lowered the miss in BOTH tests vs the model before it.
  let curLoo = heldout.flat_loo!;
  let curWf = heldout.flat_wf!;
  for (const t of heldout.terms.slice(1)) {
    if (t.kept) {
      assert.ok(t.loo_miss! < curLoo, `${t.term} kept but LOO did not improve`);
      assert.ok(t.wf_miss! < curWf, `${t.term} kept but WF did not improve`);
      curLoo = t.loo_miss!;
      curWf = t.wf_miss!;
    }
  }
  // Final fitted model agrees with the held-out summary.
  assert.equal(fitted.peers, heldout.peers);
  // Direct evals agree with the selection summary.
  const loo = looEval(tokenisedPeers(snapshot), snapshot.as_of, fitted.terms);
  const wf = walkForwardEval(tokenisedPeers(snapshot), snapshot.as_of, fitted.terms);
  assert.equal(loo.miss, heldout.loo_miss);
  assert.equal(wf.miss, heldout.walkforward_miss);
});

test('token odds: Brier in [0,1], implied = if-launches x odds', () => {
  const { summary } = buildOdds(snapshot);
  assert.ok(summary.brier >= 0 && summary.brier <= 1);
  assert.ok(summary.base_brier >= 0 && summary.base_brier <= 1);
  assert.equal(summary.launched, tokenisedPeers(snapshot).length);
  const board = buildBoard(snapshot);
  for (const row of board) {
    assert.ok(row.token_odds > 0 && row.token_odds < 1, `${row.slug} odds ${row.token_odds}`);
    assert.ok(Math.abs(row.implied_value_usd - Math.round(row.if_launches_usd * row.token_odds)) <= 1);
    assert.ok(row.if_launches_usd >= row.implied_value_usd, 'if-launches must be the full value');
  }
});

test('token odds on the real snapshot: held-out Brier + differentiated odds', () => {
  const real = parseSnapshot(readFileSync(join(root, 'data', 'snapshot.json'), 'utf8'));
  real.fit_peers = parsePeers(readFileSync(join(root, 'data', 'peers-expanded.json'), 'utf8'));
  const { summary, oddsBySlug } = buildOdds(real);
  // The held-out (LOO) Brier exists and is worse than in-sample but still
  // beats the base rate — the honest figure, not the flattering one.
  assert.ok(summary.brier_loo !== null && summary.brier_loo >= 0 && summary.brier_loo <= 1);
  assert.ok(summary.brier_loo! >= summary.brier, 'LOO Brier must not beat the in-sample Brier');
  assert.ok(summary.brier_loo! < summary.base_brier, `LOO Brier ${summary.brier_loo} must beat base ${summary.base_brier}`);
  assert.ok(summary.brier < summary.base_brier, `in-sample Brier ${summary.brier} must beat base ${summary.base_brier}`);
  // The board rows' odds genuinely differ (real listing dates split the
  // age cohorts): at least 4 distinct values across the board.
  const board = buildBoard(real);
  const distinct = new Set(board.map((r) => r.token_odds));
  assert.ok(distinct.size >= 4, `board odds must have >= 4 distinct values, got ${distinct.size}: ${[...distinct].join(', ')}`);
  for (const row of board) {
    assert.ok(row.token_odds > 0 && row.token_odds < 1);
    assert.ok(Math.abs(row.implied_value_usd - Math.round(row.if_launches_usd * row.token_odds)) <= 1);
  }
  // The odds map covers every protocol slug.
  assert.equal(oddsBySlug.size, real.protocols.filter((p) => p.category !== 'CEX').length);
});

test('range honesty: shares in [0,1] with counts', () => {
  const { fitted } = selectTerms(snapshot);
  const honesty = rangeHonesty(snapshot, fitted);
  assert.ok(honesty.loo_n >= 2);
  for (const v of [honesty.p25_75_loo, honesty.p25_75_wf, honesty.p10_90_loo, honesty.p10_90_wf]) {
    if (v !== null) assert.ok(v >= 0 && v <= 1, `honesty share ${v}`);
  }
});

test('bootstrap: 200 refits, ordered ranges, sane rank ranges', () => {
  const { board, radar } = buildRadar(snapshot);
  assert.equal(radar.bootstrap.refits, BOOTSTRAP_REFITS);
  assert.equal(radar.bootstrap.refits, 200);
  for (const row of board) {
    assert.ok(row.range_p10 <= row.range_p25, `${row.slug} P10 > P25`);
    assert.ok(row.range_p25 <= row.range_p75, `${row.slug} P25 > P75`);
    assert.ok(row.range_p75 <= row.range_p90, `${row.slug} P75 > P90`);
    assert.ok(row.range_p10 > 0 && row.range_p90 > 0);
    assert.ok(row.rank_lo <= row.rank_hi, `${row.slug} rank range inverted`);
    assert.ok(row.rank_lo >= 1 && row.rank_hi <= board.length);
  }
  // The bootstrap really ran: at least one row's range is wider than a point.
  assert.ok(board.some((r) => r.range_p90 > r.range_p10), 'all bootstrap ranges are points — refits did nothing');
});

test('farm plan: exactly 10 steps, totals are the sums of the steps', () => {
  const board = buildBoard(snapshot);
  for (const row of board) {
    assert.equal(row.farm_steps.length, 10, `${row.slug} has ${row.farm_steps.length} steps`);
    for (const step of row.farm_steps) {
      for (const field of ['text', 'cost', 'time', 'cost_usd', 'minutes', 'when', 'pool', 'pool_url', 'claim_url'] as const) {
        assert.ok(step[field] !== undefined && step[field] !== null, `${row.slug} step missing ${field}`);
      }
      assert.ok(step.text.length >= 20, `${row.slug} step text too short`);
      assert.ok(step.pool_url.startsWith('https://'), `${row.slug} pool_url ${step.pool_url}`);
      assert.ok(step.claim_url.startsWith('https://'), `${row.slug} claim_url ${step.claim_url}`);
    }
    const costSum = Math.round(row.farm_steps.reduce((a, s) => a + s.cost_usd, 0) * 100) / 100;
    const minSum = row.farm_steps.reduce((a, s) => a + s.minutes, 0);
    assert.ok(Math.abs(costSum - row.farm.total_cost_usd) < 0.01, `${row.slug} cost sum ${costSum} != total ${row.farm.total_cost_usd}`);
    assert.equal(minSum, row.farm.total_minutes);
    // venue_url from the snapshot is the pool/claim page.
    const proto = snapshot.protocols.find((p) => p.slug === row.slug)!;
    if (proto.venue_url) assert.equal(row.farm_steps[0]!.pool_url, proto.venue_url);
    // farmSteps/farmTotals agree with the row.
    const steps = farmSteps(proto, row.age_days);
    const totals = farmTotals(proto, row.age_days);
    assert.equal(steps.length, 10);
    assert.equal(totals.total_cost_usd, row.farm.total_cost_usd);
  }
});

test('verdicts: counts add up, net/hour is net divided by hours', () => {
  const { board, radar } = buildRadar(snapshot);
  const counts = radar.verdict_counts;
  assert.equal(counts.farm + counts.marginal + counts.skip, board.length);
  for (const row of board) {
    assert.ok(['FARM', 'MARGINAL', 'SKIP'].includes(row.verdict));
    const expected = row.farm.total_hours > 0 ? Math.round((row.net_usd / row.farm.total_hours) * 100) / 100 : 0;
    assert.ok(Math.abs(row.net_per_hour_usd - expected) < 0.02, `${row.slug} net/hour ${row.net_per_hour_usd} != ${expected}`);
    if (row.verdict === 'SKIP') assert.ok(row.net_usd <= 0, `${row.slug} SKIP with positive net`);
    if (row.verdict === 'FARM') {
      assert.ok(row.net_usd > row.farm.tbill_usd + row.farm.time_value_usd, `${row.slug} FARM below the T-bill + $25/h bar`);
    }
  }
});

test('board gate: boardIssue is null on the fixture board', () => {
  const board = buildBoard(snapshot);
  assert.equal(boardIssue(board, snapshot), null);
});

test('parseSnapshot refuses bad input', () => {
  assert.throws(() => parseSnapshot('not json'), /not JSON/);
  assert.throws(() => parseSnapshot('{"as_of":"2026-12-03"}'), /floor_usd|source|protocols/);
});

test('category comps come from the snapshot peers', () => {
  const comps = buildCategoryComps(snapshot);
  assert.ok(comps.global_peers >= 3);
  assert.ok(comps.global_multiple >= MODEL.comp_floor && comps.global_multiple <= MODEL.comp_cap);
});

test('fitPeers: expanded set replaces the snapshot peers, fallback when absent', () => {
  // Without fit_peers the fit falls back to the snapshot's own tokenised peers.
  assert.deepEqual(fitPeers(snapshot), tokenisedPeers(snapshot));
  // With the real expanded file the fit uses the expanded set, not the 9 peers.
  const real = parseSnapshot(readFileSync(join(root, 'data', 'snapshot.json'), 'utf8'));
  real.fit_peers = parsePeers(readFileSync(join(root, 'data', 'peers-expanded.json'), 'utf8'));
  const fit = fitPeers(real);
  assert.ok(fit.length > tokenisedPeers(real).length, `expanded set (${fit.length}) must be larger than the snapshot peers (${tokenisedPeers(real).length})`);
  assert.ok(fit.length >= 30, 'expanded set must carry >= 30 peers');
  assert.ok(fit.every((p) => p.category !== 'CEX' && p.tvl_usd > 0 && (p.mcap_usd ?? 0) > 0 && p.token_status !== 'sunset'));
  assert.ok(fit.some((p) => p.category === 'Derivatives'), 'expanded set must carry Derivatives peers');
});

test('held-out on the expanded set: multi-pass keeps the interacting terms', () => {
  const real = parseSnapshot(readFileSync(join(root, 'data', 'snapshot.json'), 'utf8'));
  real.fit_peers = parsePeers(readFileSync(join(root, 'data', 'peers-expanded.json'), 'utf8'));
  const { heldout, fitted } = selectTerms(real);
  assert.equal(heldout.peers, fitPeers(real).length);
  assert.ok(heldout.strong, '42 peers must count as a strong test');
  // The final model beats the flat baseline in BOTH tests by a clear margin.
  assert.ok(heldout.loo_miss! < heldout.flat_loo! * 0.85, `LOO ${heldout.loo_miss} must beat flat ${heldout.flat_loo} by >15%`);
  assert.ok(heldout.walkforward_miss! < heldout.flat_wf! * 0.5, `WF ${heldout.walkforward_miss} must beat flat ${heldout.flat_wf} by >50%`);
  // Every kept term improved BOTH tests at the moment it was added (the terms
  // table is in addition order, so each kept row improves on the row above).
  let curLoo = heldout.flat_loo!;
  let curWf = heldout.flat_wf!;
  for (const t of heldout.terms.slice(1)) {
    if (t.kept) {
      assert.ok(t.loo_miss! < curLoo, `${t.term} kept but LOO did not improve`);
      assert.ok(t.wf_miss! < curWf, `${t.term} kept but WF did not improve`);
      curLoo = t.loo_miss!;
      curWf = t.wf_miss!;
    }
  }
  // The category effect is among the kept terms (it lifts the perps multiple
  // back to the range the perps peers themselves show).
  assert.ok(fitted.terms.includes('category effect, ridge'), 'category effect must be kept on the expanded set');
  assert.equal(fitted.peers, heldout.peers);
});

test('printed ranges are widened to the conformal (LOO residual) width', () => {
  const real = parseSnapshot(readFileSync(join(root, 'data', 'snapshot.json'), 'utf8'));
  real.fit_peers = parsePeers(readFileSync(join(root, 'data', 'peers-expanded.json'), 'utf8'));
  const { board } = buildRadar(real);
  const { fitted } = selectTerms(real);
  const conf = looResidualQuantiles(real, fitted);
  assert.ok(conf !== null, 'conformal quantiles must exist');
  // Every row's printed range is at least as wide as the conformal interval
  // around its implied value, and the ranges stay ordered.
  for (const row of board) {
    const iv = row.implied_value_usd;
    assert.ok(row.range_p25 <= Math.round(iv * Math.exp(conf!.q25)) + 1, `${row.slug} P25 wider than conformal`);
    assert.ok(row.range_p75 >= Math.round(iv * Math.exp(conf!.q75)) - 1, `${row.slug} P75 narrower than conformal`);
    assert.ok(row.range_p10 <= Math.round(iv * Math.exp(conf!.q10)) + 1, `${row.slug} P10 wider than conformal`);
    assert.ok(row.range_p90 >= Math.round(iv * Math.exp(conf!.q90)) - 1, `${row.slug} P90 narrower than conformal`);
    assert.ok(row.range_p10 <= row.range_p25 && row.range_p25 <= row.range_p75 && row.range_p75 <= row.range_p90, `${row.slug} ranges out of order`);
  }
  // The conformal width is much wider than the bootstrap-only width was:
  // the printed P25-P75 must span at least x0.5-x2 on the top row.
  const top = board[0]!;
  assert.ok(top.range_p25 / top.implied_value_usd < 0.5, 'top row P25 must be below half the implied value');
  assert.ok(top.range_p75 / top.implied_value_usd > 2, 'top row P75 must be above twice the implied value');
});
