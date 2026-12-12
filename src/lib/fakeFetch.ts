/** Resolve after `ms` (default: random 300–600ms) to simulate network latency. */
export function fakeFetch<T = void>(ms?: number, value?: T): Promise<T> {
  const delay = ms ?? 300 + Math.round(Math.random() * 300);
  return new Promise((resolve) => {
    setTimeout(() => resolve(value as T), delay);
  });
}
