// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { DeadlineExceeded, runWithBudget } from '../index.js';

const never = () => new Promise(() => {});

test('successful stages share budget and have no values in receipt', async () => {
  const out = await runWithBudget(500, async ({step, remainingMs}) => {
    const first = remainingMs();
    const v = await step('parse', () => 'not in receipt');
    await step('report', ({remainingMs: remaining}) => assert.ok(remaining() <= first));
    return v;
  });
  assert.equal(out.status, 'ok');
  assert.equal(out.value, 'not in receipt');
  assert.deepEqual(out.receipt.stages.map(s => [s.label, s.status]), [['parse','ok'],['report','ok']]);
  assert.doesNotMatch(JSON.stringify(out.receipt), /not in receipt/);
});
test('a child time cap can be caught and fall back under the same deadline', async () => {
  const out = await runWithBudget(1000, async ({step}) => {
    await assert.rejects(step('primary', never, {maxMs:12}), DeadlineExceeded);
    return step('fallback', () => 42);
  });
  assert.equal(out.status, 'ok');
  assert.equal(out.value, 42);
  assert.deepEqual(out.receipt.stages.map(s => s.status), ['timed-out','ok']);
});
test('root timeout cancels active stages and does not wait for a noncooperative task', async () => {
  const out = await runWithBudget(30, ({step}) => step('fetch', never));
  assert.equal(out.status, 'timed-out');
  assert.ok(out.error instanceof DeadlineExceeded);
  assert.equal(out.receipt.stages[0].status, 'cancelled');
});
test('signal reaches native abortable operations', async () => {
  let ended;
  const out = await runWithBudget(40, ({signal}) => {
    ended = delay(1000, null, {signal}).catch(e => e.name);
    return ended;
  });
  assert.equal(out.status, 'timed-out');
  assert.equal(await ended, 'AbortError');
});
test('external abort keeps original reason and stops work if already aborted', async () => {
  const ctrl = new AbortController();
  const reason = new Error('caller stopped');
  ctrl.abort(reason);
  const out = await runWithBudget(500, () => assert.fail('started'), {signal:ctrl.signal});
  assert.equal(out.status, 'cancelled');
  assert.equal(out.error, reason);
});
test('ordinary work failure is preserved and not confused with a timeout', async () => {
  const err = new Error('downstream failed');
  const out = await runWithBudget(500, ({step}) => step('request', () => { throw err; }));
  assert.equal(out.status, 'failed');
  assert.equal(out.error, err);
  assert.equal(out.receipt.stages[0].status, 'failed');
});
test('a blocking workflow cannot succeed after the deadline', async () => {
  const out = await runWithBudget(10, () => {
    const end = performance.now() + 25;
    while (performance.now() < end) {}
    return 'late';
  });
  assert.equal(out.status, 'timed-out');
});
test('finishing the outer workflow closes abandoned steps', async () => {
  let orphan;
  const out = await runWithBudget(500, ({step}) => {
    orphan = step('forgotten', never);
    return 123;
  });
  await assert.rejects(orphan, /Budget scope finished/);
  assert.equal(out.status, 'ok');
  assert.equal(out.receipt.stages[0].status, 'cancelled');
});
test('invalid inputs reject before useful work begins', async () => {
  await assert.rejects(runWithBudget(0, () => assert.fail()), RangeError);
  await assert.rejects(runWithBudget(500, () => assert.fail(), {signal:{}}), TypeError);
});
