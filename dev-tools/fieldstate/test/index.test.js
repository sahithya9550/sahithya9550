// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import test from 'node:test';
import { fieldState as state, fieldStates as states } from '../index.js';

test('differentiate missing, present undefined, null, empty and blank', () => {
  assert.deepEqual(states({a:undefined,b:null,c:'',d:' \n\t'}, {absent:['e'],a:['a'],b:['b'],c:['c'],d:['d']}),
    {absent:'missing',a:'undefined',b:'null',c:'empty-string',d:'blank-string'});
});
test('zero and false are present values', () => {
  assert.equal(state({a:0}, ['a']), 'number');
  assert.equal(state({a:false}, ['a']), 'boolean');
});
test('skip both inherited fields and accessors without calling them', () => {
  const obj = Object.create({inherited:'secret'});
  Object.defineProperty(obj, 'getter', {get() { assert.fail('Getter was invoked'); }});
  assert.equal(state(obj, ['inherited']), 'missing');
  assert.equal(state(obj, ['getter']), 'accessor');
  assert.equal(state(obj, ['getter','nested']), 'accessor');
});
test('supports literal dotted keys, arrays, and sparse indexes', () => {
  const input = {'a.b': [ , 'x']};
  assert.equal(state(input, ['a.b']), 'array');
  assert.equal(state(input, ['a.b',0]), 'missing');
  assert.equal(state(input, ['a.b',1]), 'string');
});
test('does not enumerate or output values', () => {
  const input = { port: 'SEED_NOT_FOR_OUTPUT', get another() { assert.fail('Getter invoked'); } };
  assert.equal(JSON.stringify(states(input, {port:['port']})), '{"port":"string"}');
});
test('reports blocked traversal and unavailable proxy reflection separately', () => {
  assert.equal(state({a:null}, ['a','b']), 'blocked');
  const {proxy,revoke} = Proxy.revocable({},{}); revoke();
  assert.equal(state(proxy, ['a']), 'unavailable');
});
test('rejects invalid paths and accessors in selectors', () => {
  for (const p of [[],[null],[NaN],[-1],Array(257).fill('a'),Array(2),'user.token']) {
    assert.throws(() => state({},p), TypeError);
  }
  assert.throws(() => states({}, {get bad() { assert.fail('selector getter was invoked'); }}),
    {name:'TypeError',message:'Selectors must be data properties.'});
});
test('handles nonfinite numbers and nested objects', () => {
  assert.equal(state({a:Infinity}, ['a']), 'non-finite-number');
  assert.equal(state({a:{}}, ['a']), 'object');
});
test('output labels are own properties, including literal __proto__', () => {
  const result = states({a:1},{['__proto__']:['a']});
  assert.equal(Object.getPrototypeOf(result), Object.prototype);
  assert.equal(Object.getOwnPropertyDescriptor(result, '__proto__').value, 'number');
});
