import { isDeepStrictEqual } from 'node:util';

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.hasOwn(value, key);
const nonempty = value => typeof value === 'string' && value.length > 0;
const equal = (a, b) => isDeepStrictEqual(a, b);
const cacheStatus = value => ['HIT', 'MISS'].includes(value) ? value.toLowerCase() : 'unknown';

function taskIndex(summary) {
  if (!isRecord(summary) || !Array.isArray(summary.tasks)) {
    throw new TypeError('Expected a Turborepo summary with a tasks array.');
  }
  const index = new Map();
  for (const [slot, task] of summary.tasks.entries()) {
    if (!isRecord(task) || !nonempty(task.taskId)) throw new TypeError('Task is missing a valid taskId.');
    if (index.has(task.taskId)) throw new TypeError('Summary contains duplicate task IDs.');
    index.set(task.taskId, { task, slot: slot + 1 });
  }
  return index;
}

function compareInputs(a, b) {
  if (![a, b].every(x => isRecord(x) && Object.values(x).every(nonempty))) return null;
  const counts = { added: 0, removed: 0, modified: 0 };
  for (const key of Object.keys(a)) {
    if (!own(b, key)) counts.removed++;
    else if (a[key] !== b[key]) counts.modified++;
  }
  for (const key of Object.keys(b)) if (!own(a, key)) counts.added++;
  return counts;
}

function addCategory(out, objA, objB, field, label, predicate = x => x != null) {
  if (isRecord(objA) && isRecord(objB) && own(objA, field) && own(objB, field)
      && predicate(objA[field]) && predicate(objB[field]) && !equal(objA[field], objB[field])) out.push(label);
}

function compareTask(before, after, summaryA, summaryB) {
  const { task: a } = before;
  const { task: b } = after;
  const available = nonempty(a.hash) && nonempty(b.hash);
  const hashComparison = available ? (a.hash === b.hash ? 'same' : 'changed') : 'unknown';
  const oldCache = cacheStatus(a.cache?.status);
  const newCache = cacheStatus(b.cache?.status);
  const fields = [];
  const fileInputs = compareInputs(a.inputs, b.inputs);
  if (fileInputs && Object.values(fileInputs).some(Boolean)) fields.push('hashed-file-inputs');
  addCategory(fields, a, b, 'hashOfExternalDependencies', 'external-dependency-hash', x => typeof x === 'string');
  addCategory(fields, a, b, 'resolvedTaskDefinition', 'resolved-task-configuration', isRecord);
  addCategory(fields, a, b, 'cliArguments', 'task-cli-arguments', Array.isArray);
  addCategory(fields, a, b, 'envMode', 'environment-mode', nonempty);
  addCategory(fields, a.environmentVariables, b.environmentVariables, 'configured', 'configured-environment-fingerprints', Array.isArray);
  addCategory(fields, a.environmentVariables, b.environmentVariables, 'inferred', 'inferred-environment-fingerprints', Array.isArray);
  addCategory(fields, summaryA, summaryB, 'globalCacheInputs', 'reported-global-cache-inputs', isRecord);
  let finding = 'cache-status-unavailable';
  let next = 'Use saved run summaries from actual executions, not a dry run.';
  if (newCache === 'hit') {
    finding = 'candidate-hit';
    next = 'The candidate run reported a hit; no miss diagnosis is needed.';
  } else if (newCache === 'miss' && hashComparison === 'changed') {
    finding = 'task-hash-changed';
    next = fields.length
      ? 'Review the reported changed categories. These differences are evidence, not proof of the only cause.'
      : 'The task fingerprint changed but the inspected fields do not show why. Compare dependency tasks and global settings.';
  } else if (newCache === 'miss' && hashComparison === 'same') {
    finding = 'same-hash-candidate-miss';
    next = 'Check cache mode or forced execution, whether an artifact was saved, and whether the candidate had access to that cache. The summary alone cannot distinguish these.';
  } else if (newCache === 'miss') {
    finding = 'candidate-miss-hash-unavailable';
    next = 'Compare actual runs with recorded hashes. Do not assume a changed fingerprint or a missing artifact.';
  }
  return {
    baselineTask: before.slot,
    candidateTask: after.slot,
    baselineCache: oldCache,
    candidateCache: newCache,
    hashComparison, finding, changedCategories: fields, fileInputs, next,
  };
}

/** Compare task summaries. Returned reports contain no supplied strings. */
export function compareTurbo(baseline, candidate, taskId) {
  const old = taskIndex(baseline), next = taskIndex(candidate);
  if (taskId !== undefined && (!nonempty(taskId) || (!old.has(taskId) && !next.has(taskId)))) {
    throw new TypeError('Selected task not found in either summary.');
  }
  const tasks = [];
  for (const [id, b] of next) {
    if (taskId !== undefined && taskId !== id) continue;
    const a = old.get(id);
    tasks.push(a ? compareTask(a, b, baseline, candidate) : {
      baselineTask: null, candidateTask: b.slot, finding: 'task-not-in-baseline',
      next: 'Use a baseline that ran the same task.',
    });
  }
  for (const [id, a] of old) {
    if (next.has(id) || (taskId !== undefined && taskId !== id)) continue;
    tasks.push({ baselineTask: a.slot, candidateTask: null, finding: 'task-not-in-candidate',
      next: 'Check whether the candidate run selected the same task.' });
  }
  return { format: 'cachewhy/turbo@1', tasks };
}

const outcomes = new Set(['exact-hit', 'prefix-restore', 'miss', 'unknown']);
function actionsEvidence(input) {
  if (!isRecord(input) || !outcomes.has(input.outcome)) {
    throw new TypeError('Actions evidence requires a supported outcome.');
  }
  for (const field of ['key', 'version', 'scope']) {
    if (own(input, field) && !nonempty(input[field])) {
      throw new TypeError('Optional Actions evidence fields must be nonempty strings.');
    }
  }
  return input;
}

export function compareActions(baseline, candidate) {
  const a = actionsEvidence(baseline), b = actionsEvidence(candidate);
  const compare = f => own(a, f) && own(b, f) ? (a[f] === b[f] ? 'same' : 'changed') : 'unknown';
  const key = compare('key'), version = compare('version'), scope = compare('scope');
  let finding = 'lookup-unverified';
  let next = 'Record evidence of an exact hit, prefix restore, or miss. A false cache-hit result alone is not sufficient.';
  if (b.outcome === 'exact-hit') {
    finding = 'candidate-exact-hit';
    next = 'The supplied evidence records an exact hit.';
  } else if (b.outcome === 'prefix-restore') {
    finding = 'candidate-prefix-restore';
    next = 'A fallback entry restored. Verify installed dependencies and whether the exact-key entry saved after a successful job.';
  } else if (b.outcome === 'miss' && key === 'changed') {
    finding = 'primary-key-changed';
    next = 'Inspect primary-key inputs and restore-key configuration. A changed key does not rule out other causes.';
  } else if (b.outcome === 'miss' && (version === 'changed' || scope === 'changed')) {
    finding = 'version-or-scope-changed';
    next = 'Check cache paths, compression platform, and branch access. The recorded version or scope changed, but may not be the only cause.';
  } else if (b.outcome === 'miss' && key === 'same') {
    finding = 'same-key-candidate-miss';
    next = 'Check whether the artifact saved, whether the scope and version match, and whether the entry expired. The evidence does not identify a unique cause.';
  } else if (b.outcome === 'miss') {
    finding = 'miss-key-unavailable';
    next = 'Compare the exact requested keys privately, and check cache version and branch scope.';
  }
  return { format: 'cachewhy/actions@1', baselineOutcome: a.outcome, candidateOutcome: b.outcome,
    keyComparison: key, versionComparison: version, scopeComparison: scope, finding, next };
}
