# Developer package catalog

Seven independent packages with separate installation files, documentation, and Apache-2.0 licenses. The list below is in recommended launch order.

| # | Package | Purpose | Public download | Intended registry |
| ---: | --- | --- | --- | --- |
| 1 | [DeadlineReceipt](deadline-receipt/README.md) · [License](deadline-receipt/LICENSE) | One deadline and timing receipt for a multi-step async operation. | [npm tarball](releases/sahithya9550-deadline-receipt-0.1.0.tgz) | npm |
| 2 | [CiteCheck](citecheck/README.md) · [License](citecheck/LICENSE) | Check exact AI quotes against the current version of the cited source. | [npm tarball](releases/sahithya9550-citecheck-0.1.0.tgz) | npm |
| 3 | [FieldState](fieldstate/README.md) · [License](fieldstate/LICENSE) | Distinguish missing, blank, null, and present fields without returning their values. | [npm tarball](releases/sahithya9550-fieldstate-0.1.0.tgz) | npm |
| 4 | [EnvTrace](envtrace/README.md) · [License](envtrace/LICENSE) | Trace Docker Compose environment overrides without printing values. | [npm tarball](releases/sahithya9550-envtrace-0.1.0.tgz) | npm |
| 5 | [CacheWhy](cachewhy/README.md) · [License](cachewhy/LICENSE) | Explain what changed between two cache runs, without guessing the cause. | [npm tarball](releases/sahithya9550-cachewhy-0.1.0.tgz) | npm |
| 6 | [Lockfile Brief](lockfile-brief/README.md) · [License](lockfile-brief/LICENSE) | Separate requested, downstream, and unexplained lockfile changes. | [npm tarball](releases/sahithya9550-lockfile-brief-0.1.0.tgz) | npm |
| 7 | [RetireCheck](retirecheck/README.md) · [License](retirecheck/LICENSE) | Run a test with and without a workaround to see whether it is ready for review. | [Python wheel](releases/retirecheck_preview-0.1.0-py3-none-any.whl) · [source archive](releases/retirecheck_preview-0.1.0.tar.gz) | PyPI |

## Install from the public GitHub files

These packages are **not yet listed in the npm registry or PyPI**. The commands below install the public, versioned GitHub artifacts directly. No account is needed to download them. Select only the packages you need.

### JavaScript

~~~sh
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-deadline-receipt-0.1.0.tgz
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-citecheck-0.1.0.tgz
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-fieldstate-0.1.0.tgz
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-envtrace-0.1.0.tgz
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-cachewhy-0.1.0.tgz
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-lockfile-brief-0.1.0.tgz
~~~

### Python

~~~sh
python -m pip install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/retirecheck_preview-0.1.0-py3-none-any.whl
~~~

The [SHA-256 checksums](releases/SHA256SUMS) cover each downloadable artifact. Check each package's README for supported runtimes, examples, and known limits.

## Feedback

For a reproducible issue, include the package name, version, runtime, and a synthetic sample. Don't include credentials, private source documents, real environment values, or internal logs.
