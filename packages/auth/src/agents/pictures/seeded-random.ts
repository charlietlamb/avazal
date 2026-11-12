const MODULUS = 2_147_483_647;
const HASH_SEED = 90_731;
const MULTIPLIER = 48_271;

const hashOf = (text: string) =>
  [...text].reduce(
    (total, character) => (total * 31 + character.charCodeAt(0)) % MODULUS,
    HASH_SEED
  );

export const randomFrom = (seed: string) => {
  let state = (hashOf(seed) % (MODULUS - 1)) + 1;
  return () => {
    state = (state * MULTIPLIER) % MODULUS;
    return state / MODULUS;
  };
};
