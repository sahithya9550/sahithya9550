#!/usr/bin/env node
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { compareActions, compareTurbo } from './lib.mjs';

const usage = 'Usage: cachewhy turbo BASELINE.json CANDIDATE.json [--task TASK_ID] | cachewhy actions BASELINE.json CANDIDATE.json | cachewhy demo';
const cap = 16 * 1024 * 1024;

async function readJson(path) {
  let file;
  try {
    file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
    const stats = await file.stat();
    if (!stats.isFile() || stats.size > cap) throw new Error();
    const bytes = Buffer.alloc(stats.size + 1);
    let total = 0;
    while (total < bytes.length) {
      const { bytesRead } = await file.read(bytes, total, bytes.length - total, null);
      if (bytesRead === 0) break;
      total += bytesRead;
    }
    if (total !== stats.size) throw new Error();
    return JSON.parse(bytes.subarray(0, total).toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    throw new TypeError('Input must be a readable, stable JSON file no larger than 16 MiB.');
  } finally {
    await file?.close();
  }
}

try {
  const args = process.argv.slice(2);
  if (args.length === 1 && ['--help', '-h', 'help'].includes(args[0])) {
    console.log(usage);
  } else {
    let output;
    if (args.length === 1 && args[0] === 'demo') {
      const a = await readJson(new URL('./examples/turbo-before.json', import.meta.url));
      const b = await readJson(new URL('./examples/turbo-after.json', import.meta.url));
      output = compareTurbo(a, b);
    } else if (args[0] === 'turbo' && (args.length === 3 || (args.length === 5 && args[3] === '--task'))) {
      output = compareTurbo(await readJson(args[1]), await readJson(args[2]), args[4]);
    } else if (args[0] === 'actions' && args.length === 3) {
      output = compareActions(await readJson(args[1]), await readJson(args[2]));
    } else {
      console.error(usage);
      process.exitCode = 2;
    }
    if (output) console.log(JSON.stringify(output, null, 2));
  }
} catch (error) {
  console.error(error instanceof TypeError ? 'CacheWhy: ' + error.message : 'CacheWhy: unable to finish comparison.');
  process.exitCode = 2;
}
