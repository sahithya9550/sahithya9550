// SPDX-License-Identifier: Apache-2.0
const LIMITS = Object.freeze({
  sources: 500,
  citations: 250,
  identifier: 128,
  sourceText: 262144,
  totalText: 4194304,
  quote: 4096,
});

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, name) => Object.hasOwn(value, name);
const field = (value, name) => own(value, name) ? value[name] : undefined;
const validToken = value => typeof value === 'string'
  && value.length > 0 && value.length <= LIMITS.identifier && value.trim().length > 0;

function stop(error, sourceIndex) {
  const report = { ok: false, error, results: [] };
  if (sourceIndex !== undefined) report.sourceIndex = sourceIndex;
  return report;
}

/**
 * Verify structured citations against a caller-trusted current snapshot.
 * Text matching is exact UTF-16 and performed locally. Reports never include inputs.
 */
export function verifyCitations(sources, citations) {
  if (!Array.isArray(sources)) return stop('invalid-sources');
  if (!Array.isArray(citations)) return stop('invalid-citations');
  if (citations.length === 0) return stop('empty-citations');
  if (sources.length > LIMITS.sources) return stop('too-many-sources');
  if (citations.length > LIMITS.citations) return stop('too-many-citations');

  const current = new Map();
  let units = 0;
  for (let i = 0; i < sources.length; i++) {
    const item = sources[i];
    if (!isRecord(item)) return stop('invalid-source', i);
    const id = field(item, 'id');
    const revision = field(item, 'revision');
    const text = field(item, 'text');
    if (!validToken(id) || !validToken(revision)
      || typeof text !== 'string' || text.length > LIMITS.sourceText) {
      return stop('invalid-source', i);
    }
    if (current.has(id)) return stop('duplicate-source-id', i);
    units += text.length;
    if (units > LIMITS.totalText) return stop('total-source-text-limit', i);
    current.set(id, { revision, text });
  }

  const results = [];
  for (let index = 0; index < citations.length; index++) {
    results.push(check(current, citations[index], index));
  }
  return { ok: results.every(result => result.status === 'verified'), results };
}

function check(current, citation, index) {
  const reject = status => ({ index, status });
  if (!isRecord(citation)) return reject('invalid-citation');
  const sourceId = field(citation, 'sourceId');
  if (!validToken(sourceId)) return reject('invalid-source-id');
  const revision = field(citation, 'revision');
  if (!validToken(revision)) return reject('invalid-revision');
  const source = current.get(sourceId);
  if (source === undefined) return reject('source-not-found');
  // Revision must match even when the quoted text survives an edit.
  if (source.revision !== revision) return reject('stale-revision');

  const quote = field(citation, 'quote');
  if (typeof quote !== 'string' || quote.length === 0 || quote.length > LIMITS.quote || !quote.trim()) {
    return reject('invalid-quote');
  }
  if (own(citation, 'offset')) {
    const start = citation.offset;
    if (!Number.isSafeInteger(start) || start < 0 || start > source.text.length) {
      return reject('invalid-offset');
    }
    if (!source.text.startsWith(quote, start)) return reject('offset-mismatch');
    return { index, status: 'verified', start, end: start + quote.length };
  }

  const first = source.text.indexOf(quote);
  if (first === -1) return reject('quote-not-found');
  if (source.text.indexOf(quote, first + 1) !== -1) return reject('ambiguous-quote');
  return { index, status: 'verified', start: first, end: first + quote.length };
}
