# CiteCheck

**Check whether each quoted RAG citation appears in the exact current version of its source.** CiteCheck is a zero-dependency, local Node.js library. It does not call a model, fetch documents, or infer whether a quote supports a claim.

## Quick start

Requires Node.js 18+. From a downloaded package tarball:

~~~sh
npm install ./sahithya9550-citecheck-0.1.0.tgz
~~~

~~~js
import { verifyCitations } from '@sahithya9550/citecheck';

const currentSources = [
  { id: 'refund-policy', revision: 'r2', text: 'Returns are accepted for 30 days.' },
];
const citations = [
  { sourceId: 'refund-policy', revision: 'r2', quote: '30 days' },
  { sourceId: 'refund-policy', revision: 'r1', quote: '30 days' },
];
console.log(verifyCitations(currentSources, citations));
// {
//   ok: false,
//   results: [
//     { index: 0, status: 'verified', start: 25, end: 32 },
//     { index: 1, status: 'stale-revision' }
//   ]
// }
~~~

Citations and source collections must be structured arrays. Use plain JSON-compatible data. Supply source IDs, current revision IDs, and source text from your own trusted store. A citation must specify that source and revision; a quote that still exists in a newer revision does not rescue a stale citation. Use unique revision IDs whenever a source changes.

Quotes match exactly, case-sensitively and without normalization, whitespace cleanup, or fuzzy matching. Repeated or overlapping matches are ambiguous unless the citation supplies an `offset` that verifies exactly. Offsets are zero-based **UTF-16 code units**, like JavaScript string indexing; `end` is exclusive. Missing or invalid fields, stale revisions, unmatched quotes, and wrong offsets cannot pass. An empty citation list or duplicate source IDs fail the whole report before individual verification. Reports never repeat quotes, source text, IDs, or revisions.

Limits: 500 sources, 250 citations, 128 code units per ID or revision, 256 Ki code units per source and 4 Mi code units across sources, and 4,096 code units per quote. No semantic entailment, coverage check, source authentication, or protection against a caller supplying an untrusted source snapshot. Only use `ok` as one check in a larger application.

Run `npm test` in a source checkout. Apache-2.0.
