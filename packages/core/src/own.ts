// Own-property helpers for records keyed by data (card values, action ids, trait ids). A key such
// as "constructor" or "__proto__" must behave like any other key, so reads check `hasOwn` and
// writes use `defineProperty` instead of assignment.

export function readOwn<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

export function setOwn<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

/** Returns the own value at `key`, creating it with `make` when absent. */
export function ensureOwn<T>(record: Record<string, T>, key: string, make: () => T): T {
  const existing = readOwn(record, key);
  if (existing !== undefined) return existing;
  const created = make();
  setOwn(record, key, created);
  return created;
}
