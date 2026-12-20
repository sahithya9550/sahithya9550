export type FieldPath = readonly [string | number, ...(string | number)[]];
export type FieldState =
  | 'missing' | 'blocked' | 'accessor' | 'unavailable'
  | 'undefined' | 'null' | 'empty-string' | 'blank-string' | 'string'
  | 'number' | 'non-finite-number' | 'boolean' | 'bigint'
  | 'symbol' | 'function' | 'array' | 'object';

export declare function fieldState(input: unknown, path: FieldPath): FieldState;
export declare function fieldStates<S extends Readonly<Record<string, FieldPath>>>(
  input: unknown,
  selectors: S,
): { [K in keyof S]: FieldState };
