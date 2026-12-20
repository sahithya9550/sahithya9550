#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
import {parseArgs} from 'node:util';
import {trace, TraceError} from '../src/index.js';

const help = `EnvTrace: explain Compose variable sources without showing values.
Usage: envtrace --file compose.yaml --service web --key VARIABLE [--env-file FILE ...] [--json]
Run from the Compose file directory, unless supplying explicit --env-file inputs.
This inspects a single file, not a running container. Run only on trusted local configurations.`;
try {
  const {values} = parseArgs({options:{
    file:{type:'string',short:'f'}, service:{type:'string',short:'s'}, key:{type:'string',short:'k'},
    'env-file':{type:'string',multiple:true}, json:{type:'boolean'}, help:{type:'boolean',short:'h'}
  }});
  if (values.help) console.log(help);
  else if (!values.file || !values.service || !values.key) {
    console.error(help); process.exitCode = 2;
  } else {
    const result = trace({...values, envFiles:values['env-file']});
    if (values.json) console.log(JSON.stringify(result,null,2));
    else {
      console.log(result.service + ' / ' + result.variable);
      for (const label of ['interpolation','container']) {
        const value = result[label];
        console.log(label + ': ' + value.state + (value.source ? ' from ' + value.source : ''));
        if (value.overridden.length) console.log('  overrides: ' + value.overridden.join(', '));
        for (const ref of value.references ?? [])
          console.log('  references ' + ref.name + ': ' + ref.state + (ref.source ? ' from ' + ref.source : ''));
        if (value.reason) console.log('  ' + value.reason);
      }
      if (result.suggestion) console.log('Next: ' + result.suggestion);
    }
  }
} catch (error) {
  console.error('envtrace: ' + (error instanceof TraceError ? error.message : 'invalid arguments or unverified input; use --help'));
  process.exitCode = 2;
}
