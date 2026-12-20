# FieldState

**Is the field missing, blank, null, or present?** Get a small status string without returning the field's value. FieldState is a zero-dependency JavaScript utility for config loaders, API diagnostics, form libraries, and test helpers. It is not a schema validator or logger.

## Install

~~~sh
npm install https://raw.githubusercontent.com/sahithya9550/sahithya9550/main/dev-tools/releases/sahithya9550-fieldstate-0.1.0.tgz
~~~

Public GitHub package, installable with npm; not an npm registry listing. Published as an ES module with TypeScript declarations. Node.js 20+; the module uses only standard JavaScript APIs.

## Example

~~~js
import { fieldState, fieldStates } from '@sahithya9550/fieldstate';

const input = { email: '  ', retryCount: 0, apiKey: 'example-only' };
console.log(fieldState(input, ['email'])); // blank-string
console.log(fieldStates(input, {
  email: ['email'],
  retries: ['retryCount'],
  apiKey: ['apiKey'],
  region: ['region'],
})); // { email: 'blank-string', retries: 'number', apiKey: 'string', region: 'missing' }
~~~

Paths are arrays: `['user', 'name']` is nested; `['user.name']` is a literal dotted key. Only own data properties are traversed. Accessors return `accessor` without invoking ordinary getters. `blocked` means a parent was not an object; `unavailable` means reflection failed. Field states don't validate formats (a nonempty invalid email is still a string) or compare values.

Use trusted ordinary records and selectors. JavaScript proxy traps can execute user code during reflection. Your output labels must be safe to log; you supply them. Do not log the original input alongside the report just because the report itself contains no values.

## Development

Run `npm test` from the source directory. Apache-2.0.
