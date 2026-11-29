export interface SeededRandom {
  readonly chance: (probability: number) => boolean;
  readonly int: (min: number, max: number) => number;
  readonly next: () => number;
  readonly pick: <A>(items: readonly A[]) => A;
}

const MODULUS = 2_147_483_647;
const MULTIPLIER = 48_271;

export const seededRandom = (seed: number): SeededRandom => {
  let state = (Math.abs(Math.trunc(seed)) % (MODULUS - 1)) + 1;
  const next = () => {
    state = (state * MULTIPLIER) % MODULUS;
    return (state - 1) / (MODULUS - 1);
  };
  const int = (min: number, max: number) =>
    min + Math.floor(next() * (max - min + 1));
  return {
    chance: (probability) => probability > 0 && next() < probability,
    int,
    next,
    pick: <A>(items: readonly A[]) => {
      const item = items[int(0, items.length - 1)];
      if (item === undefined) {
        throw new Error("pick from an empty list");
      }
      return item;
    },
  };
};
