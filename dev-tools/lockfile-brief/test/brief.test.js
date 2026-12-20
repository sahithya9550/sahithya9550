// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { briefLockfiles } from '../index.js';

const fixture = name => readFileSync(new URL('../examples/' + name, import.meta.url), 'utf8');
const npmBefore = fixture('npm-before.json');
const npmAfter = fixture('npm-after.json');
const pnpmBefore = fixture('pnpm-before.yaml');
const pnpmAfter = fixture('pnpm-after.yaml');
const requested = {requested: ['example-tool']};
const json = JSON.stringify;
const npm = (nodes, root = {}, lockfileVersion = 3) => json({lockfileVersion, packages: {'': root, ...nodes}});

test('npm explains an exact dependency path without guessing at the other dependency', () => {
  const view = briefLockfiles(npmBefore, npmAfter, requested);
  const classes = Object.fromEntries(view.changes.map(r => [r.name, r.classification]));
  assert.deepEqual(classes, {
    'example-tool': 'requested-direct',
    'nested-util': 'observed-downstream',
    'other-tool': 'unexplained',
  });
  assert.equal(view.coverage.graphLimited, false);
  assert.equal(view.rootChanges[0].specifier, undefined);
  assert.equal(view.rootChanges[0].specChanged, true);
});

test('npm lockfile version 2 root records are supported', () => {
  const a = JSON.parse(npmBefore);
  const b = JSON.parse(npmAfter);
  a.lockfileVersion = 2;
  b.lockfileVersion = 2;
  assert.equal(briefLockfiles(json(a), json(b), requested).changes.length, 3);
});

test('clean npm comparison and unspecified requested packages', () => {
  assert.deepEqual(briefLockfiles(npmBefore, npmBefore, requested).changes, []);
  assert.ok(briefLockfiles(npmBefore, npmAfter).changes.every(r => r.classification === 'unexplained'));
});

test('nested npm resolution uses the nearest supported package', () => {
  const root = {dependencies: {example: '1.0.0'}};
  const before = {
    'node_modules/example': {version:'1.0.0', dependencies:{helper:'^1.0.0'}},
    'node_modules/example/node_modules/helper': {version:'1.0.0'},
    'node_modules/helper': {version:'1.0.0'},
  };
  const after = structuredClone(before);
  after['node_modules/example/node_modules/helper'].version = '1.0.1';
  after['node_modules/helper'].version = '1.0.1';
  const rows = briefLockfiles(npm(before,root), npm(after,root), {requested:['example']}).changes;
  assert.equal(rows.find(r => r.location === 'node_modules/helper').classification, 'unexplained');
  assert.equal(rows.find(r => r.location !== 'node_modules/helper').classification, 'observed-downstream');
});

test('same-version resolution change is reported without URLs or integrity values', () => {
  const row = {'node_modules/example': {version:'1.0.0', resolved:'https://sensitive-fake-secret@registry.invalid', integrity:'example-secret-before'}};
  const newer = {'node_modules/example': {...row['node_modules/example'], resolved:'https://new-example-secret@registry.invalid', integrity:'example-secret-after'}};
  const report = briefLockfiles(npm(row), npm(newer));
  assert.deepEqual(report.changes[0].fields, ['resolved','integrity']);
  assert.doesNotMatch(json(report), /secret|registry.invalid/);
});

test('pnpm v9 distinguishes root package, observed transitive snapshot, unrelated snapshot', () => {
  const view = briefLockfiles(pnpmBefore, pnpmAfter, requested);
  assert.equal(view.coverage.graphLimited, false);
  assert.deepEqual(view.changes.map(r => r.classification), [
    'requested-direct','requested-direct','observed-downstream','observed-downstream','unexplained','unexplained',
  ]);
  assert.ok(view.changes.every(r => ['added','removed'].includes(r.change)));
});

test('pnpm peer snapshot identities stay omitted, not silently paired', () => {
  const opaque = pnpmBefore.replace('  other-tool@1.0.0: {}\n', '  other-tool@1.0.0(peer@1.0.0): {}\n')
    .replace('  other-tool@1.0.0: {}\n', '  other-tool@1.0.0(peer@1.0.0): {}\n');
  const view = briefLockfiles(opaque, pnpmAfter, requested);
  assert.equal(view.coverage.omittedBefore, 1);
  assert.equal(view.coverage.graphLimited, true);
});

test('multi-workspace pnpm leaves transitive classification unexplained', () => {
  const workspace = pnpmAfter.replace('packages:', '  packages/workspace-demo: {}\npackages:');
  const view = briefLockfiles(pnpmBefore, workspace, requested);
  assert.equal(view.coverage.graphLimited, true);
  assert.ok(view.changes.filter(r => r.name === 'nested-util').every(r => r.classification === 'unexplained'));
});

test('parser rejects malformed input, incompatible formats, unsupported versions and unsafe names', () => {
  assert.throws(() => briefLockfiles('{"sensitive-fixture":', npmAfter), /Invalid npm lockfile JSON\.$/);
  assert.throws(() => briefLockfiles('lockfileVersion: [private-test-fixture', pnpmAfter), /Invalid or unsupported pnpm lockfile YAML\.$/);
  assert.throws(() => briefLockfiles(npmBefore, pnpmAfter), /same package manager/);
  assert.throws(() => briefLockfiles(npmBefore, npmAfter, {requested:['https://not-a-name']}), /npm package names/);
  assert.throws(() => briefLockfiles(npm({}, {}, 1), npmAfter), /version 2 or 3/);
});

test('CLI supports help and machine-readable output', () => {
  const cwd = fileURLToPath(new URL('..', import.meta.url));
  const cmd = (args) => spawnSync(process.execPath, ['bin/lockfile-brief.js', ...args], {cwd, encoding:'utf8'});
  assert.equal(cmd(['--help']).status, 0);
  const result = cmd(['--json','--requested','example-tool','examples/npm-before.json','examples/npm-after.json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).changes.length, 3);
});

test('CLI returns exit 2 and never prints the offending parser contents', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lockbrief-test-'));
  try {
    const f = join(dir, 'bad.yaml');
    writeFileSync(f, 'private-input-content: [');
    const cli = fileURLToPath(new URL('../bin/lockfile-brief.js', import.meta.url));
    const result = spawnSync(process.execPath, [cli, f, f], {encoding:'utf8'});
    assert.equal(result.status, 2);
    assert.doesNotMatch(result.stderr, /private-input|bad\.yaml/);
  } finally { rmSync(dir, {recursive:true,force:true}); }
});
