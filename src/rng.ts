export type Rng = () => number;

export const mulberry32 = (seed: number): Rng => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const standardNormal = (rng: Rng): number => {
  const u = Math.max(rng(), 1e-12);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

const Z90 = 1.6448536269514722;

export const sampleLogNormal = (rng: Rng, median: number, lo: number, hi: number): number => {
  const sigma = Math.log(hi / lo) / (2 * Z90);
  return median * Math.exp(sigma * standardNormal(rng));
};

export const quantile = (sorted: readonly number[], q: number): number => {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lower = Math.floor(pos);
  const upper = Math.ceil(pos);
  const a = sorted[lower] ?? NaN;
  const b = sorted[upper] ?? a;
  return a + (b - a) * (pos - lower);
};
