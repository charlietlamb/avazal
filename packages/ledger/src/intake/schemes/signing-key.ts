import { Either, Encoding, Option } from "effect";

export const SECRET_PREFIX = "whsec_";
const MIN_KEY_BYTES = 24;

export const decodeSigningKey = (secret: string): Option.Option<Uint8Array> =>
  Encoding.decodeBase64(
    secret.startsWith(SECRET_PREFIX)
      ? secret.slice(SECRET_PREFIX.length)
      : secret
  ).pipe(
    Either.getRight,
    Option.filter((key) => key.length >= MIN_KEY_BYTES)
  );
