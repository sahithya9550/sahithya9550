# DeadlineReceipt

**One timeout for a workflow, plus a receipt showing where the time went.** A fetch, retry, and fallback can otherwise each start a fresh timer. DeadlineReceipt gives them one overall budget and records the timing and outcome of explicit steps. It's a small, ESM JavaScript/TypeScript library with no runtime dependencies.

## Install

~~~sh
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-deadline-receipt-0.1.0.tgz
~~~

Public GitHub package, installable with npm, not an npm registry listing. Node.js 20+; uses standard JavaScript and Web timer/abort APIs. No backend or account.

## Try it

~~~js
import { runWithBudget } from '@sahithya9550/deadline-receipt';

const result = await runWithBudget(250, async ({ step }) => {
  try {
    await step('primary', () => new Promise(() => {}), { maxMs: 35 });
  } catch {
    return step('fallback', () => 'cached result');
  }
});
console.log(result.receipt);
// stages: primary timed-out, fallback ok. No result bodies in the receipt.
~~~

For work that supports cancellation, pass the step's `signal` to your API, e.g. `step('profile', async ({signal}) => (await fetch(url, {signal})).json())`. Include response body consumption inside the step if it should count toward the deadline.

## Contract

- Budget starts when you call `runWithBudget`; optional caps never give a step more time than the workflow has left. `remainingMs()` is available on the workflow and step contexts.
- The result contains a status, a value or error, and a separate receipt. **Log the receipt only**, with static public labels, not the whole result. It contains step names, timing, and status, not return values or error messages.
- A step rejects when it fails or is cancelled; the workflow can handle it. An uncaught step error is a workflow failure unless the overall deadline itself expired. Await all started steps. Remaining steps are cancelled on workflow exit.
- A timeout stops waiting once JavaScript can run; it cannot interrupt synchronous code, undo side effects, or stop operations that ignore AbortSignal. It is not a cross-service deadline protocol. Scheduling is subject to the host's event loop.
- Similar foundations already exist in [AbortSignal](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal) and [gRPC deadlines](https://grpc.io/docs/guides/deadlines/). This package focuses on local named steps and a data-free timing receipt.

Source tests: `npm test`. Apache-2.0.
