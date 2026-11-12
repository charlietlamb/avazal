import { Effect, Random, Schema } from "effect";
import type { IdPrefix } from "./prefixes";

const CROCKFORD = "0123456789abcdefghjkmnpqrstvwxyz";
const ID_LENGTH = 20;

export const randomCrockford = (length: number) =>
  Effect.gen(function* () {
    let body = "";
    for (let index = 0; index < length; index += 1) {
      body += CROCKFORD[yield* Random.nextIntBetween(0, CROCKFORD.length)];
    }
    return body;
  });

export const makeId = <const Prefix extends IdPrefix>(prefix: Prefix) =>
  randomCrockford(ID_LENGTH).pipe(
    Effect.map((body) => `${prefix}_${body}` as `${Prefix}_${string}`)
  );

export const makeBrandedId = <A, const Prefix extends IdPrefix>(
  schema: Schema.Schema<A, `${Prefix}_${string}`>,
  prefix: Prefix
): Effect.Effect<A> =>
  makeId(prefix).pipe(Effect.flatMap(Schema.decode(schema)), Effect.orDie);
