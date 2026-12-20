import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyCitations as verify } from './index.js';

const sources = [{ id: 'private-id', revision: 'private-r2', text: '🧪 30 days; support.' }];
const one = extra => ({ sourceId: 'private-id', revision: 'private-r2', quote: '30 days', ...extra });
const result = (collection, citation) => verify(collection, [citation]).results[0];

test('exact matches yield zero-based UTF-16 offsets and no raw inputs', () => {
  const report = verify(sources, [one()]);
  assert.deepEqual(report, { ok: true, results: [{ index: 0, status: 'verified', start: 3, end: 10 }] });
  assert.equal(sources[0].text.slice(3, 10), one().quote);
  assert.doesNotMatch(JSON.stringify(report), /private|30 days|support/);
});

test('stale citation cannot pass even when text survived', () => {
  assert.equal(result(sources, one({ revision: 'private-r1', offset: 3 })).status, 'stale-revision');
  assert.equal(verify(sources, [one(), one({ revision: 'private-r1' })]).ok, false);
});

test('bad identifier, missing revision, unknown source, absent quote', () => {
  assert.equal(result(sources, one({ sourceId: undefined })).status, 'invalid-source-id');
  assert.equal(result(sources, one({ revision: undefined })).status, 'invalid-revision');
  assert.equal(result(sources, one({ sourceId: 'other' })).status, 'source-not-found');
  assert.equal(result(sources, one({ quote: '30 Days' })).status, 'quote-not-found');
  assert.equal(result(sources, one({ quote: ' ' })).status, 'invalid-quote');
  assert.equal(result(sources, null).status, 'invalid-citation');
});

test('detects overlapping ambiguity unless provided a verified offset', () => {
  const many = [{ ...sources[0], text: 'aaaaa' }];
  assert.equal(result(many, one({ quote: 'aaa' })).status, 'ambiguous-quote');
  assert.deepEqual(result(many, one({ quote: 'aaa', offset: 2 })),
    { index: 0, status: 'verified', start: 2, end: 5 });
  assert.equal(result(many, one({ quote: 'aaa', offset: 3 })).status, 'offset-mismatch');
  assert.equal(result(many, one({ quote: 'aaa', offset: 1.5 })).status, 'invalid-offset');
  assert.equal(result(many, one({ quote: 'aaa', offset: 6 })).status, 'invalid-offset');
});

test('provided wrong offset is never rescued by searching elsewhere', () => {
  assert.equal(result(sources, one({ offset: 2 })).status, 'offset-mismatch');
});

test('empty citations, malformed collections, duplicate IDs, and limits fail closed', () => {
  assert.equal(verify(sources, []).error, 'empty-citations');
  assert.equal(verify(null, [one()]).error, 'invalid-sources');
  assert.equal(verify(sources, null).error, 'invalid-citations');
  assert.equal(verify([,], [one()]).error, 'invalid-source');
  assert.deepEqual(verify([...sources, { ...sources[0], revision: 'private-r3' }], [one()]),
    { error: 'duplicate-source-id', ok: false, results: [], sourceIndex: 1 });
  assert.equal(verify(Array(501), [one()]).error, 'too-many-sources');
  assert.equal(verify(sources, Array(251)).error, 'too-many-citations');
  assert.equal(verify([{ ...sources[0], text: 'a'.repeat(262145) }], [one()]).error, 'invalid-source');
  const block = 'a'.repeat(262144);
  const many = Array.from({ length: 17 }, (_, id) => ({ id: String(id), revision: 'r1', text: block }));
  assert.equal(verify(many, [one()]).error, 'total-source-text-limit');
});
