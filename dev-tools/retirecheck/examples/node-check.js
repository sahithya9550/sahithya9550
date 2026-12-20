// SPDX-License-Identifier: Apache-2.0
// The same contract in JavaScript, without installing a test framework.
const fixed = process.argv[2] === "fixed";
let amount = fixed ? 80 : "80";
if (process.env.RETIRECHECK_WORKAROUND === "on") {
    amount = Number(amount);
}
if (amount === "80") process.exitCode = 10;
else process.exitCode = amount === 80 ? 0 : 1;
