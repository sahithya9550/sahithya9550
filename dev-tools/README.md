# Developer Tools

Three small, independent Node.js command-line tools that explain common development and CI problems. They run locally, don't require an account, and don't post or change your project's files.

| Tool | What it explains | Quickstart |
|---|---|---|
| **EnvTrace** | Which input supplied a Docker Compose variable, and whether a higher-priority setting left it blank. It omits values. | [Docs and example](envtrace/README.md) |
| **CacheWhy** | What changed between two Turborepo runs and what the supplied evidence can say about a cache miss. | [Docs and example](cachewhy/README.md) |
| **Lockfile Brief** | What changed between two lockfiles, and which changes can or cannot be tied to a dependency path. | [Docs and example](lockfile-brief/README.md) |

## Reusable libraries

**[FieldState](fieldstate/README.md)** gives JavaScript and TypeScript code fixed field statuses such as missing, blank, and present, without returning field values. Use it in config loaders, diagnostics, and forms. It has no runtime dependencies.

**[DeadlineReceipt](deadline-receipt/README.md)** shares one timeout across async steps and returns a compact timing receipt. Use it in API clients, retries, and fallback paths without adding runtime dependencies.

## Install with npm

These versioned packages are hosted here on public GitHub, **not listed in the npm registry**. Use the full URLs (put them in quotes in a shell when needed):

~~~sh
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-envtrace-0.1.0.tgz
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-cachewhy-0.1.0.tgz
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-lockfile-brief-0.1.0.tgz
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-fieldstate-0.1.0.tgz
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-deadline-receipt-0.1.0.tgz
~~~

Install only the tool you need. Then run `npm exec -- envtrace --help`, `npm exec -- cachewhy --help`, or `npm exec -- lockfile-brief --help`.

## Report an issue

Include the tool version, your Node.js version, and the smallest synthetic example that reproduces the difference. Never attach real environment files, cache credentials, internal logs, or private registry URLs. See each tool's README for supported formats and known limits. Tools are released under Apache-2.0; bundled or separately installed dependencies retain their own licenses.
