# EnvTrace

**Why is that Docker Compose variable blank?** EnvTrace explains which source wins at each of two stages: substitution into the Compose file, and declaration in the service environment. It reports names, source types, and set/empty/missing/unknown states. It never prints values or file paths and makes no network calls while analyzing configuration.

## Quick start

Requires Node.js 20+. Once installed, run this from the directory holding a trusted project's Compose file:

```sh
envtrace --file compose.yml --service web --key ENVTRACE_DEMO_SETTING
```

Use `--json` for a machine-readable report. Repeat `--env-file FILE` to model explicit CLI interpolation files. They are not the same as a service's `env_file`.

Try the packaged `examples/` folder from a source checkout:

```sh
npm ci
(cd examples && node ../bin/envtrace.js --file compose.yml --service web --key ENVTRACE_DEMO_SETTING)
```

With no shell variable called `ENVTRACE_DEMO_INPUT`, the result is:

```text
web / ENVTRACE_DEMO_SETTING
interpolation: missing
container: empty from environment
  overrides: service env_file #1
  references ENVTRACE_DEMO_INPUT: missing
Next: If service env_file should supply this value, remove the overriding environment entry.
```

Here the service's env file supplies the variable, but the explicit YAML entry wins even when substitution produced an empty value.

## What 0.1 covers

- **Interpolation:** shell then explicit CLI env files (last wins), or shell then the local project `.env`. It distinguishes a present-but-empty value from a missing value.
- **Container declaration:** service `environment` mapping or list and one or more service `env_file` declarations (last one wins; an explicit `environment` entry takes precedence). Basic dollar references and double-dollar escapes are supported in explicit values.
- **Boundaries:** one explicit Compose file, one service, one variable at a time. It is not the Docker Compose engine. No merges, aliases, includes, extends, image `ENV`, CLI `run -e` overrides, runtime inspection, control variables that change Compose project discovery, or arbitrary dotenv expressions. Complex interpolation, pass-through declarations, and certain dotenv values are marked unverified. Invalid or unsupported input that prevents a useful result exits 2. A successful report exits 0 regardless of set/empty/missing state.
- **Privacy:** value contents and file paths are deliberately absent, but service and variable names may themselves be sensitive. Review reports before sharing. Use only trusted local configuration because named env files are read from disk.

Read [Docker’s interpolation rules](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) and [container environment precedence](https://docs.docker.com/compose/how-tos/environment-variables/envvars-precedence/). The original user reports are [Compose #1171](https://github.com/docker/compose/issues/1171) and [#10650](https://github.com/docker/compose/issues/10650).

## API

```js
import { trace } from '@sahithya9550/envtrace';
const report = trace({file: 'compose.yml', service: 'web', key: 'ENVTRACE_DEMO_SETTING'});
```

Run `npm test` for the automated tests. Licensed under Apache-2.0.
