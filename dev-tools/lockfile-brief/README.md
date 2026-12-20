# Lockfile Brief

**See what changed when you asked to update one dependency.** Lockfile Brief reads two lockfiles and separates your requested direct packages, changes in their observed dependency paths, and changes it cannot explain. A path is evidence of a relationship, not proof of what caused an update.

## Quick start

With Node.js 20+ and the package installed, save the previous lockfile separately and run:

~~~sh
lockfile-brief --requested example-tool before-lock.json after-lock.json
~~~

For the included synthetic example, from the source directory:

~~~sh
npm ci
node bin/lockfile-brief.js --requested example-tool examples/npm-before.json examples/npm-after.json
node bin/lockfile-brief.js --requested example-tool examples/pnpm-before.yaml examples/pnpm-after.yaml
~~~

The report shows `example-tool` as requested, `nested-util` on its observed dependency path, and the unrelated-looking `other-tool` as unexplained. Pass `--requested` once per package and `--json` for machine-readable output. If no requests are named, direct declaration changes are still shown, but dependency changes remain unexplained. Exit 2 means invalid input; ordinary diffs exit 0.

## Library API (ES modules)

~~~js
import { readFile } from 'node:fs/promises';
import { briefLockfiles } from '@sahithya9550/lockfile-brief';

const before = await readFile('before-lock.json', 'utf8');
const after = await readFile('after-lock.json', 'utf8');
const report = briefLockfiles(before, after, {requested: ['example-tool']});
console.log(report.changes);
~~~

## Scope and privacy

- Supports [npm package-lock v2/v3](https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/) and [pnpm lockfile v9](https://github.com/pnpm/pnpm/blob/v9.15.9/lockfile/types/src/index.ts). Inputs must be the same format, UTF-8, at most 8 MiB each.
- For npm, captures version, integrity, resolution and dependency-field changes at supported install locations. For pnpm, snapshot identities retain separate additions and removals rather than guessing which version replaced which. Reports direct declaration changes without printing raw specifiers, registry URLs, or integrity strings.
- Workspace links, peer-specific pnpm snapshots, opaque or nonregistry snapshot identities, and dependencies this version cannot resolve are not fully modeled. Unsupported entries are counted when omitted. Other lockfile versions and kinds such as Yarn, Cargo or uv are not supported.
- Reads local data only. No registry requests during analysis, no execution of project code, and no rewriting lockfiles. Package names are visible in the result, so review reports from private projects before sharing.

Run `npm test` to check the supported cases. [Apache-2.0](LICENSE).
