import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { compareActions, compareTurbo } from './lib.mjs';

const task = (id, hash, status, extra = {}) => ({ taskId: id, hash, cache: { status }, ...extra });
const summary = (...tasks) => ({ tasks });

test('pairs tasks by ID even when order changes and does not echo data', () => {
  const before = summary(task('SECRET-ID-foo', 'SECRET-HASH-A', 'HIT', {
    inputs: { 'SECRET-PATH-a': 'aaa', 'SECRET-PATH-b': 'bbb' },
    environmentVariables: { configured: ['SECRET-ENV=aaa'] },
  }), task('bar', 'hash2', 'HIT'));
  const candidate = summary(task('bar', 'hash2', 'MISS'), task('SECRET-ID-foo', 'SECRET-HASH-B', 'MISS', {
    inputs: { 'SECRET-PATH-a': 'ccc', 'added.txt': 'ddd' },
    environmentVariables: { configured: ['SECRET-ENV=bbb'] },
  }));
  const { tasks } = compareTurbo(before, candidate);
  assert.equal(tasks[0].finding, 'same-hash-candidate-miss');
  assert.equal(tasks[0].baselineTask, 2);
  assert.equal(tasks[1].finding, 'task-hash-changed');
  assert.deepEqual(tasks[1].fileInputs, { added: 1, removed: 1, modified: 1 });
  assert.deepEqual(tasks[1].changedCategories, ['hashed-file-inputs', 'configured-environment-fingerprints']);
  assert.doesNotMatch(JSON.stringify(tasks), /SECRET|added\.txt/);
});

test('incomplete evidence remains incomplete', () => {
  const a = summary(task('x', null, 'HIT'));
  const b = summary(task('x', 'hash', 'MISS'), task('y', 'hash2', 'HIT'));
  assert.equal(compareTurbo(a, b).tasks[0].finding, 'candidate-miss-hash-unavailable');
  assert.equal(compareTurbo(a, b, 'y').tasks[0].finding, 'task-not-in-baseline');
  assert.equal(compareTurbo(b, a, 'y').tasks[0].finding, 'task-not-in-candidate');
  assert.throws(() => compareTurbo(a, b, 'z'), /not found/);
  assert.equal(compareTurbo(b, b).tasks[1].finding, 'candidate-hit');
});

test('invalid summaries fail with fixed messages', () => {
  assert.throws(() => compareTurbo({}, summary()), /tasks array/);
  assert.throws(() => compareTurbo(summary({}), summary()), /valid taskId/);
  assert.throws(() => compareTurbo(summary(task('x'), task('x')), summary()), /duplicate/);
});

test('unavailable and unknown cache statuses do not infer a miss', () => {
  const r = compareTurbo(summary(task('a', 'hash', 'HIT')), summary(task('a', 'hash2', 'UNKNOWN')));
  assert.equal(r.tasks[0].finding, 'cache-status-unavailable');
});

test('normalized Actions distinguishes exact, fallback, unknown, scope and changed key', () => {
  const base = { outcome: 'exact-hit', key: 'secret-key', version: 'version', scope: 'old' };
  const verify = (extra, finding) => {
    const result = compareActions(base, extra);
    assert.equal(result.finding, finding);
    assert.doesNotMatch(JSON.stringify(result), /secret-key|new-scope|new-key/);
  };
  verify({ outcome: 'prefix-restore' }, 'candidate-prefix-restore');
  verify({ outcome: 'unknown' }, 'lookup-unverified');
  verify({ outcome: 'miss', key: 'new-key' }, 'primary-key-changed');
  verify({ outcome: 'miss', key: 'secret-key', scope: 'new-scope' }, 'version-or-scope-changed');
  verify({ outcome: 'miss', key: 'secret-key' }, 'same-key-candidate-miss');
  verify({ outcome: 'miss' }, 'miss-key-unavailable');
  verify({ outcome: 'exact-hit' }, 'candidate-exact-hit');
  assert.throws(() => compareActions(base, { outcome: 'false' }), /requires a supported outcome/);
});

test('entry point runs demo and suppresses parse exception text', () => {
  const cli = new URL('./cli.mjs', import.meta.url);
  const path = fileURLToPath(cli);
  const demo = JSON.parse(execFileSync(process.execPath, [path, 'demo'], { encoding: 'utf8' }));
  assert.deepEqual(demo.tasks.map(x => x.finding), ['same-hash-candidate-miss', 'task-hash-changed']);
  const dir = mkdtempSync(join(tmpdir(), 'cachewhy-test-'));
  try {
    const bad = join(dir, 'SECRET-FILE.json');
    writeFileSync(bad, 'SECRET-DATA-not-json');
    const failure = spawnSync(process.execPath, [path, 'turbo', bad, bad], { encoding: 'utf8' });
    assert.equal(failure.status, 2);
    assert.match(failure.stderr, /readable, stable JSON/);
    assert.doesNotMatch(failure.stderr, /SECRET/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
