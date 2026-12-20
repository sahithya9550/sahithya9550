// SPDX-License-Identifier: Apache-2.0
const MAX_MS = 2_147_483_647;
const clock = () => performance.now();
const left = until => Math.max(0, Math.floor(until - clock()));

function validateMs(ms) {
  if (!Number.isSafeInteger(ms) || ms < 1 || ms > MAX_MS) {
    throw new RangeError('Expected an integer duration between 1 and 2147483647 ms.');
  }
}

export class DeadlineExceeded extends Error {
  constructor() {
    super('The deadline was reached.');
    this.name = 'DeadlineExceeded';
  }
}

function bound(deadline, parent, work, finish = () => {}) {
  const controller = new AbortController();
  const { signal } = controller;
  const timeout = new DeadlineExceeded();
  let done = false;
  let timer;
  const cancel = () => controller.abort(parent.reason);
  const stop = () => { if (!done) controller.abort(new Error('Budget scope finished.')); };
  const promise = new Promise(resolve => {
    const settle = (status, detail) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      parent?.removeEventListener('abort', cancel);
      signal.removeEventListener('abort', aborted);
      finish(status);
      resolve(status === 'ok' ? { status, value: detail } : { status, error: detail });
    };
    const aborted = () => settle(signal.reason === timeout ? 'timed-out' : 'cancelled', signal.reason);
    const expire = () => {
      if (done) return;
      const remaining = deadline - clock();
      if (remaining <= 0) controller.abort(timeout);
      else timer = setTimeout(expire, Math.min(MAX_MS, Math.ceil(remaining)));
    };
    signal.addEventListener('abort', aborted, { once: true });
    if (parent?.aborted) cancel();
    else parent?.addEventListener('abort', cancel, { once: true });
    if (!done) expire();
    if (done) return;
    Promise.resolve().then(() => {
      if (!done && clock() >= deadline) controller.abort(timeout);
      if (!done) return work({ signal, remainingMs: () => left(deadline) });
    }).then(
      value => {
        if (!done && clock() >= deadline) controller.abort(timeout);
        if (!done) settle('ok', value);
      },
      error => {
        if (!done && clock() >= deadline) controller.abort(timeout);
        if (!done) settle('failed', error);
      },
    );
  });
  return { promise, stop, get done() { return done; } };
}

/** Run a workflow with a shared deadline and return a value-free stage receipt. */
export async function runWithBudget(ms, work, { signal: external } = {}) {
  validateMs(ms);
  if (typeof work !== 'function') throw new TypeError('Expected a workflow function.');
  if (external !== undefined && !(external instanceof AbortSignal)) {
    throw new TypeError('Expected a native AbortSignal from this realm.');
  }
  const started = clock();
  const deadline = started + ms;
  const stages = [];
  const active = new Set();
  let closed = false;
  const root = bound(deadline, external, controls => {
    const step = (label, fn, { maxMs } = {}) => {
      if (closed) return Promise.reject(new Error('Budget scope finished.'));
      if (typeof label !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/.test(label)) {
        return Promise.reject(new TypeError('Expected a short, static step label.'));
      }
      if (typeof fn !== 'function') return Promise.reject(new TypeError('Expected a step function.'));
      if (maxMs !== undefined) {
        try { validateMs(maxMs); } catch (error) { return Promise.reject(error); }
      }
      if (stages.length >= 500) return Promise.reject(new RangeError('At most 500 steps per workflow.'));
      const began = clock();
      const limit = maxMs === undefined ? deadline : Math.min(deadline, began + maxMs);
      const stage = { label, status: 'cancelled', elapsedMs: 0 };
      stages.push(stage);
      const handle = bound(limit, controls.signal, fn, status => {
        stage.status = status;
        stage.elapsedMs = Math.round(clock() - began);
      });
      if (!handle.done) active.add(handle);
      const result = handle.promise.then(outcome => {
        active.delete(handle);
        if (outcome.status === 'ok') return outcome.value;
        throw outcome.error;
      });
      // The caller can still await/reject this promise; avoid unhandled rejections
      // if an abandoned workflow stops awaiting an in-flight step.
      result.catch(() => {});
      return result;
    };
    return work({ ...controls, step });
  });
  const outcome = await root.promise;
  closed = true;
  for (const current of active) current.stop();
  return {
    ...outcome,
    receipt: {
      budgetMs: ms,
      elapsedMs: Math.round(clock() - started),
      stages: stages.map(stage => ({ ...stage })),
    },
  };
}
