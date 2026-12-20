#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
import { openSync, fstatSync, readSync, closeSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { briefLockfiles } from '../index.js';

const help = `Usage: lockfile-brief [--json] [--requested package]... <before> <after>
Compare npm package-lock v2/v3 or pnpm v9 lockfiles. Never edits either file.
Try: lockfile-brief --requested example-tool examples/npm-before.json examples/npm-after.json`;

function read(path, label) {
  const max = 8 * 1024 * 1024;
  let fd;
  try {
    fd = openSync(path, 'r');
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > max) throw new Error();
    const bytes = Buffer.allocUnsafe(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const n = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!n) break;
      offset += n;
    }
    if (offset !== stat.size) throw new Error();
    return new TextDecoder('utf-8', {fatal: true}).decode(bytes.subarray(0, offset));
  } catch { throw new TypeError(`Could not read the ${label} lockfile as stable UTF-8 (8 MiB maximum).`); }
  finally { if (fd !== undefined) closeSync(fd); }
}

function explain(result) {
  const {format, rootChanges, changes, coverage} = result;
  const lines = [`Lockfile Brief | ${format} | ${changes.length} reported package entr${changes.length === 1 ? 'y' : 'ies'} changed`];
  if (rootChanges.length) {
    lines.push('', 'Direct declarations:');
    for (const row of rootChanges) lines.push(
      `  ${row.name}${row.requested ? ' [requested]' : ''}  ${row.beforeSection ?? 'absent'} -> ${row.afterSection ?? 'absent'}${row.specChanged ? ' (specifier changed)' : ''}`);
  }
  const labels = {
    'requested-direct': 'Requested direct packages',
    'observed-downstream': 'Observed downstream changes (not proof of cause)',
    unexplained: 'Unexplained changes',
  };
  for (const [group, title] of Object.entries(labels)) {
    const rows = changes.filter((row) => row.classification === group);
    if (!rows.length) continue;
    lines.push('', `${title}:`);
    for (const row of rows) {
      const a = row.before ? row.before.version ?? 'version unavailable' : 'absent';
      const b = row.after ? row.after.version ?? 'version unavailable' : 'absent';
      lines.push(`  ${row.name}  ${a} -> ${b}  [${row.location}]${row.fields.length ? ' · ' + row.fields.join(', ') : ''}`);
    }
  }
  if (coverage.graphLimited) lines.push('', 'Coverage limited: some dependency links were not modeled.');
  if (coverage.omittedBefore || coverage.omittedAfter) lines.push(
    `Unsupported entries omitted: before=${coverage.omittedBefore}, after=${coverage.omittedAfter}.`);
  return lines.join('\n');
}

try {
  let args;
  try {
    args = parseArgs({allowPositionals: true, options: {
      help: {type: 'boolean', short: 'h'},
      json: {type: 'boolean'},
      requested: {type: 'string', multiple: true},
    }});
  } catch { throw new TypeError('Invalid options. Run lockfile-brief --help.'); }
  if (args.values.help) console.log(help);
  else {
    if (args.positionals.length !== 2) throw new TypeError(help);
    const [a, b] = args.positionals;
    const result = briefLockfiles(read(a, 'before'), read(b, 'after'), {requested: args.values.requested});
    console.log(args.values.json ? JSON.stringify(result, null, 2) : explain(result));
  }
} catch (error) {
  // Never echo parsers’ original messages, filesystem paths, or lockfile values.
  console.error('lockfile-brief: ' + (error instanceof TypeError ? error.message : 'Unable to compare lockfiles.'));
  process.exitCode = 2;
}
