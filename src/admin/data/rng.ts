/* Deterministic RNG. Every (seed, ISO date, stream) gets its own mulberry32 stream, so adding a
   consumer never shifts another day's numbers and "today" does not reshuffle history (plan §6.3). */

/** FNV-1a 32-bit hash of a string. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(a: number): () => number {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Rng {
  /** Uniform [0, 1) */
  next: () => number;
  range: (lo: number, hi: number) => number;
  int: (lo: number, hiInclusive: number) => number;
  chance: (p: number) => boolean;
  /** Standard normal (Box–Muller). */
  normal: (mean?: number, sd?: number) => number;
  /** Multiplicative noise: exp(N(0, sd)). */
  lognormal: (sd: number) => number;
  /** Poisson draw (Knuth below 30, normal approximation above). */
  poisson: (lambda: number) => number;
  /** Index drawn from non-negative weights. */
  weighted: (weights: ArrayLike<number>) => number;
  pick: <T>(items: readonly T[]) => T;
}

export function makeRng(fn: () => number): Rng {
  let spare: number | null = null;
  const normal = (mean = 0, sd = 1) => {
    if (spare != null) {
      const s = spare;
      spare = null;
      return mean + sd * s;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = fn();
    while (v === 0) v = fn();
    const mag = Math.sqrt(-2 * Math.log(u));
    spare = mag * Math.sin(2 * Math.PI * v);
    return mean + sd * mag * Math.cos(2 * Math.PI * v);
  };
  return {
    next: fn,
    range: (lo, hi) => lo + (hi - lo) * fn(),
    int: (lo, hi) => lo + Math.floor(fn() * (hi - lo + 1)),
    chance: (p) => fn() < p,
    normal,
    lognormal: (sd) => Math.exp(normal(0, sd)),
    poisson: (lambda) => {
      if (lambda <= 0) return 0;
      if (lambda > 30) return Math.max(0, Math.round(normal(lambda, Math.sqrt(lambda))));
      const L = Math.exp(-lambda);
      let k = 0;
      let p = 1;
      do {
        k++;
        p *= fn();
      } while (p > L);
      return k - 1;
    },
    weighted: (w) => {
      let total = 0;
      for (let i = 0; i < w.length; i++) total += w[i];
      let r = fn() * total;
      for (let i = 0; i < w.length; i++) {
        r -= w[i];
        if (r < 0) return i;
      }
      return w.length - 1;
    },
    pick: (items) => items[Math.floor(fn() * items.length)],
  };
}

/** The per-day stream: hash(seed, isoDate, stream). */
export function streamFor(seed: number, iso: string, stream: string): Rng {
  return makeRng(mulberry32(hashString(`${seed}|${iso}|${stream}`)));
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
