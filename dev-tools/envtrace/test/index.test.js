import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {test} from 'node:test';
import {trace} from '../src/index.js';

const CLI = resolve('bin/envtrace.js');
const KEY = 'ENVTRACE_TEST';
const fixture = (t, {environment = '["ENVTRACE_TEST=${ENVTRACE_INPUT}"]', extras = ''} = {}) => {
  const cwd = mkdtempSync(resolve(tmpdir(),'envtrace-'));
  t.after(() => rmSync(cwd,{recursive:true,force:true}));
  const put = (path, contents) => writeFileSync(resolve(cwd,path),contents);
  put('compose.yml','services:\n  web:\n    image: alpine\n    env_file: container.env\n    environment: ' + environment + '\n' + extras);
  put('container.env', KEY + '=test-fixture-secret\n');
  const run = (opts = {}) => trace({cwd,file:'compose.yml',service:'web',key:KEY,host:{},...opts});
  return {run,put,cwd};
};

test('missing interpolation becomes a blank container override', t => {
  const {run} = fixture(t);
  const report = run();
  assert.equal(report.interpolation.state,'missing');
  assert.equal(report.container.state,'empty');
  assert.equal(report.container.references[0].state,'missing');
  assert.deepEqual(report.container.overridden,['service env_file #1']);
  assert.match(report.suggestion,/remove the overriding/);
  assert.ok(!JSON.stringify(report).includes('test-fixture-secret'));
});
test('shell blank wins over .env without revealing contents', t => {
  const {run,put} = fixture(t,{environment:'["ENVTRACE_TEST=${ENVTRACE_TEST}"]'});
  put('.env', KEY + '=should-be-hidden\n');
  const report = run({host:{[KEY]:''}});
  assert.deepEqual(report.interpolation,{state:'empty',source:'shell',overridden:['project .env']});
  assert.equal(report.container.state,'empty');
});
test('later explicit CLI env file wins, and .env is excluded', t => {
  const {run,put} = fixture(t,{environment:'["ENVTRACE_TEST=${ENVTRACE_TEST}"]'});
  put('.env',KEY + '=third\n');
  put('first.env',KEY + '=\n');
  put('second.env',KEY + '=second\n');
  const report = run({envFiles:['first.env','second.env']});
  assert.deepEqual(report.interpolation,{state:'set',source:'CLI --env-file #2',overridden:['CLI --env-file #1']});
  assert.equal(report.container.state,'set');
});
test('CLI env file is not the service env_file', t => {
  const {run,put} = fixture(t,{environment:'{}'});
  put('.env',KEY + '=\n');
  const report = run();
  assert.equal(report.interpolation.state,'empty');
  assert.equal(report.container.state,'set');
  assert.equal(report.container.source,'service env_file #1');
});
test('later service env_file overrides earlier files and optional missing files are skipped', t => {
  const {run,put} = fixture(t);
  put('last.env',KEY + '=\n');
  put('compose.yml',`services:
  web:
    env_file:
      - container.env
      - path: missing.env
        required: false
      - last.env
`);
  const report = run();
  assert.equal(report.container.source,'service env_file #3');
  assert.equal(report.container.state,'empty');
  assert.deepEqual(report.container.overridden,['service env_file #1']);
});
test('unsupported expressions and bare passthrough are never guessed', t => {
  const {run,put} = fixture(t,{environment:'["ENVTRACE_TEST=${ENVTRACE_INPUT:-value}"]'});
  assert.equal(run().container.state,'unverified');
  put('compose.yml','services: {web: {environment: [ENVTRACE_TEST]}}');
  assert.equal(run().container.state,'unverified');
});
test('YAML errors never echo source lines or file paths', t => {
  const {cwd,put} = fixture(t);
  put('compose.yml','services: {web: "fixture-secret-bad-yaml');
  const result = spawnSync(process.execPath,[CLI,'-f','compose.yml','-s','web','-k',KEY],{cwd,encoding:'utf8'});
  assert.equal(result.status,2);
  assert.match(result.stderr,/invalid or unsupported Compose YAML/);
  assert.ok(!result.stderr.includes('fixture-secret'));
  assert.ok(!result.stderr.includes(cwd));
});
test('real CLI JSON emits source names but no fixture values', t => {
  const {cwd} = fixture(t);
  const result = spawnSync(process.execPath,[CLI,'-f','compose.yml','-s','web','-k',KEY,'--json'],{cwd,encoding:'utf8'});
  assert.equal(result.status,0);
  assert.equal(JSON.parse(result.stdout).container.state,'empty');
  assert.ok(!result.stdout.includes('test-fixture-secret'));
});
test('interpolation input alone does not populate container', t => {
  const {run,put} = fixture(t,{environment:'{}'});
  put('container.env','OTHER=synthetic\n');
  put('.env',KEY + '=synthetic\n');
  const report = run();
  assert.equal(report.interpolation.source,'project .env');
  assert.equal(report.container.state,'not declared');
  assert.match(report.suggestion,/do not enter/);
});

test('matches real Compose resolution for synthetic blank and shell cases',
  {skip: !process.env.ENVTRACE_COMPOSE_BIN}, t => {
    const {cwd,run,put} = fixture(t,{environment:'["ENVTRACE_TEST=${ENVTRACE_TEST}"]'});
    put('.env', KEY + '=synthetic-nonempty\n');
    for (const override of [undefined,'','synthetic-shell']) {
      const host = {...process.env};
      delete host[KEY];
      if (override !== undefined) host[KEY] = override;
      const expected = run({host}).container.state;
      const actual = spawnSync(process.env.ENVTRACE_COMPOSE_BIN,
        ['--file','compose.yml','config','--format','json'], {cwd,env:host,encoding:'utf8'});
      assert.equal(actual.status,0);
      const val = JSON.parse(actual.stdout).services.web.environment[KEY];
      assert.equal(val.length ? 'set' : 'empty',expected);
    }
  }
);
