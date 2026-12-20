# CacheWhy

**Find out whether a cache miss started with a changed key or an unavailable hit.** CacheWhy is a local CLI and importable library. It reads two JSON files, reports evidence and next checks, and never prints task IDs, file paths, cache keys, hashes, command arguments, or environment contents. No network calls, uploads, or runtime dependencies.

## Quick start

Requires Node.js 18 or newer. For a downloaded package tarball:

```sh
npm install -g ./sahithya9550-cachewhy-0.1.0.tgz
cachewhy demo
```

From a source checkout (no install needed), run `node cli.mjs demo`.

### Turborepo

Run `turbo run build --summarize` on each run, or use existing summaries from `.turbo/runs`. Then compare them locally:

```sh
cachewhy turbo baseline.json candidate.json
cachewhy turbo baseline.json candidate.json --task 'app#build'
```

Tasks are matched by ID, but the output identifies each task by its **one-based position** in each input file, not its name. It distinguishes changed hashes, the same hash with a candidate miss, hits, and incomplete evidence. File changes are aggregate counts only. If the hash is the same and the run still missed, investigate whether the artifact was saved and the cache was accessible, plus forced execution and cache settings. A summary alone cannot identify which of those happened.

Supported input matches Turborepo's camelCase run-summary task records: top-level `tasks[]`, `taskId`, and optional `hash`, `inputs` (path-to-hash mapping), `cache.status` (`HIT`/`MISS`), and other build fields. Missing hashes and unsupported status values stay unknown. No dry-run compatibility claim. [Run summaries](https://turborepo.dev/docs/reference/run#--summarize) · [Cache behavior](https://turborepo.dev/docs/crafting-your-repository/caching)

### GitHub Actions

Supply **normalized evidence**, not a raw Actions log:

```json
{
  "outcome": "miss",
  "key": "example-build-linux",
  "version": "example-version",
  "scope": "refs/heads/topic"
}
```

`outcome` is required: `exact-hit`, `prefix-restore`, `miss`, or `unknown`. The other fields are optional plain strings and never appear in output. Record a prefix restore or a miss only when you have evidence of that outcome; do not treat `cache-hit=false` alone as proof of a miss. If only uncertain evidence is available, record `unknown`. Compare with `cachewhy actions examples/actions-before.json examples/actions-after.json`. [GitHub cache key matching](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching#cache-key-matching)

## Library API

```js
import { compareTurbo, compareActions } from '@sahithya9550/cachewhy';
// Both functions return plain JSON-safe objects. Neither runs CI nor reads from disk.
const report = compareTurbo(baselineSummary, candidateSummary, 'app#build');
```

Reports go to stdout as JSON. Exit 0 means the report was generated, including reports that show a miss; exit 2 means usage or input errors. Inputs are limited to local JSON files up to 16 MiB. Review any original summary or log before sharing it: CacheWhy only limits **its own** output.

Run `npm test` in the source checkout. Apache-2.0.
