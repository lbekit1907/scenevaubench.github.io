import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rankScope } from '../src/leaderboard-core.mjs';

const read = name => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const datasets = read('datasets');
const methods = read('methods');
const metrics = read('metrics');
const result = read('results-primary');
const rows = result.rows;
const names = Object.fromEntries(methods.map(method => [method.id, method.name]));
const value = (scope, method, metric) => rows.find(row => row.scope_id === scope && row.method_id === method)?.metrics[metric];

test('published primary data has complete distinct coverage and explicit missingness', () => {
  assert.equal(methods.length, 15);
  assert.equal(datasets.length, 4);
  assert.equal(metrics.length, 9);
  assert.equal(rows.length, 75);
  assert.equal(new Set(methods.map(method => method.id)).size, 15);
  for (const scope of ['global', ...datasets.map(dataset => dataset.id)]) {
    const scoped = rows.filter(row => row.scope_id === scope);
    assert.equal(scoped.length, 15, scope);
    assert.equal(new Set(scoped.map(row => row.method_id)).size, 15, scope);
    for (const row of scoped) {
      assert.deepEqual(Object.keys(row.metrics).sort(), metrics.map(metric => metric.id).sort());
      for (const metric of metrics) {
        const score = row.metrics[metric.id];
        assert.ok(score === null || Number.isFinite(score), `${scope}/${row.method_id}/${metric.id}`);
        if (score !== null && metric.id !== 'judgeq' && metric.id !== 'bertr') assert.ok(score >= 0 && score <= 1);
      }
    }
  }
  assert.equal(rows.flatMap(row => Object.values(row.metrics)).filter(value => value === null).length, 30);
  for (const row of rows.filter(row => ['lavad', 'vadtree'].includes(row.method_id))) {
    assert.equal(row.metrics.seg05, null);
    assert.equal(row.metrics.assert, null);
    assert.equal(row.metrics.false, null);
  }
  assert.equal(datasets.reduce((sum, dataset) => sum + dataset.events, 0), 504);
  assert.equal(datasets.reduce((sum, dataset) => sum + dataset.videos, 0), 276);
  assert.equal(datasets.reduce((sum, dataset) => sum + dataset.frames, 0), 1811545);
});

test('landmark scores match the published tables', () => {
  assert.equal(value('global', 'qvad', 'auroc'), 0.649);
  assert.equal(value('global', 'qvad', 'judgesame'), 0.434);
  assert.equal(value('global', 'latern', 'assert'), 0.918);
  assert.equal(value('global', 'latern', 'false'), 0.497);
  assert.equal(value('global', 'zs-qwen35', 'bertr'), 0.486);
  assert.equal(value('streetscene', 'lavad', 'auroc'), 0.592);
  assert.equal(value('streetscene', 'lavad', 'judgesame'), 0.034);
  assert.notEqual(value('global', 'qvad', 'judgeq'), Number((['avenue','shanghaitech','streetscene','complexvad'].reduce((sum, scope) => sum + value(scope, 'qvad', 'judgeq'), 0) / 4).toFixed(3)));
});

test('False ranks ascending with ties and unavailable scores last', () => {
  const scoped = rows.filter(row => row.scope_id === 'global');
  const { sorted, ranks } = rankScope(scoped, 'false', 'asc', names);
  assert.equal(sorted[0].metrics.false, 0);
  assert.equal(ranks.get('eventvad'), 1);
  assert.equal(ranks.get('holmesvau'), 1);
  assert.equal(ranks.get('lavad'), null);
  assert.equal(ranks.get('vadtree'), null);
  assert.deepEqual(sorted.slice(-2).map(row => row.method_id), ['lavad', 'vadtree']);
  assert.notEqual(value('global', 'anomalyruler', 'auroc'), value('global', 'anomalyruler-api', 'auroc'));
});
