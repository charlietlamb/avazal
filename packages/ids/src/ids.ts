import { Effect, Random } from "effect";

const CROCKFORD = "0123456789abcdefghjkmnpqrstvwxyz";
const ID_LENGTH = 20;

export const makeId = <const Prefix extends string>(prefix: Prefix) =>
  Effect.gen(function* () {
    let body = "";
    for (let index = 0; index < ID_LENGTH; index += 1) {
      body += CROCKFORD[yield* Random.nextIntBetween(0, CROCKFORD.length)];
    }
    return `${prefix}_${body}` as `${Prefix}_${string}`;
  });
