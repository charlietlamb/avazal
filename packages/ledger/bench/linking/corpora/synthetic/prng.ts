export interface Rng {
  readonly chance: (probability: number) => boolean;
  readonly hex: (length: number) => string;
  readonly int: (below: number) => number;
  readonly pick: <T>(items: readonly T[]) => T;
  readonly range: (low: number, high: number) => number;
  readonly shuffle: <T>(items: readonly T[]) => T[];
  readonly weighted: <T>(entries: readonly (readonly [T, number])[]) => T;
}

const MODULUS = 2_147_483_647;

const seedOf = (text: string) =>
  [...text].reduce(
    (hash, char) => (hash * 131 + char.charCodeAt(0)) % MODULUS,
    7
  ) || 1;

export const makeRng = (seed: string): Rng => {
  let state = seedOf(seed);
  const next = () => {
    state = (state * 48_271) % MODULUS;
    return state / MODULUS;
  };
  for (let warmup = 0; warmup < 8; warmup++) {
    next();
  }
  const int = (below: number) => Math.floor(next() * below);
  const pick = <T>(items: readonly T[]) => items[int(items.length)] as T;
  return {
    int,
    pick,
    chance: (probability) => next() < probability,
    range: (low, high) => low + int(high - low + 1),
    hex: (length) =>
      Array.from({ length }, () => "0123456789abcdef".charAt(int(16))).join(""),
    shuffle: (items) => {
      const copy = [...items];
      for (let index = copy.length - 1; index > 0; index--) {
        const other = int(index + 1);
        [copy[index], copy[other]] = [
          copy[other] as never,
          copy[index] as never,
        ];
      }
      return copy;
    },
    weighted: (entries) => {
      const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
      let roll = next() * total;
      for (const [value, weight] of entries) {
        roll -= weight;
        if (roll < 0) {
          return value;
        }
      }
      return (entries.at(-1) as readonly [never, number])[0];
    },
  };
};
