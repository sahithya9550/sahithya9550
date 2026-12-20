// SPDX-License-Identifier: Apache-2.0
const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isObject = value => value !== null && typeof value === 'object';

function validatePath(path) {
  if (!Array.isArray(path) || !path.length || path.length > 256) {
    throw new TypeError('Expected a path array with 1 to 256 segments.');
  }
  for (let i = 0; i < path.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(path, i);
    const key = descriptor && owns(descriptor, 'value') ? descriptor.value : undefined;
    if (typeof key !== 'string' && !(Number.isSafeInteger(key) && key >= 0)) {
      throw new TypeError('Path segments must be strings or nonnegative safe integers.');
    }
  }
}

function classify(value) {
  if (value === null) return 'null';
  if (typeof value === 'string') {
    if (!value.length) return 'empty-string';
    return value.trim().length ? 'string' : 'blank-string';
  }
  if (typeof value === 'number') return Number.isFinite(value) ? 'number' : 'non-finite-number';
  if (isObject(value)) return Array.isArray(value) ? 'array' : 'object';
  return typeof value;
}

/** Inspect a trusted, explicit path using own data properties only. */
export function fieldState(input, path) {
  validatePath(path);
  let current = input;
  try {
    for (let i = 0; i < path.length; i++) {
      if (!isObject(current)) return 'blocked';
      const key = Object.getOwnPropertyDescriptor(path, i).value;
      const descriptor = Object.getOwnPropertyDescriptor(current, key);
      if (!descriptor) return 'missing';
      if (!owns(descriptor, 'value')) return 'accessor';
      current = descriptor.value;
    }
    return classify(current);
  } catch {
    return 'unavailable';
  }
}

/** Return only caller-chosen labels and fixed state strings. */
export function fieldStates(input, selectors) {
  if (!isObject(selectors) || Array.isArray(selectors)) {
    throw new TypeError('Expected a map of labels to paths.');
  }
  const entries = Object.keys(selectors).map(label => {
    const descriptor = Object.getOwnPropertyDescriptor(selectors, label);
    if (!descriptor || !owns(descriptor, 'value')) throw new TypeError('Selectors must be data properties.');
    return [label, fieldState(input, descriptor.value)];
  });
  return Object.fromEntries(entries);
}
