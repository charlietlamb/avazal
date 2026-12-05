import type { Headers } from "@effect/platform";
import { Either, Option } from "effect";

export interface RawDelivery {
  readonly body: Uint8Array;
  readonly headers: Headers.Headers;
}

type SchemeRejection = "unsigned" | "signature" | "stale";

interface Verified {
  readonly deliveryKey: string;
}

export type SchemeResult = Either.Either<Verified, SchemeRejection>;

export type Scheme = (
  delivery: RawDelivery,
  secrets: readonly string[],
  nowMillis: number
) => SchemeResult;

export const withHeaders = <const Names extends readonly string[]>(
  headers: Headers.Headers,
  names: Names,
  verify: (values: { readonly [K in keyof Names]: string }) => SchemeResult
): SchemeResult =>
  Option.match(
    Option.all(
      names.map((name) => Option.fromNullable(headers[name]))
    ) as Option.Option<{ readonly [K in keyof Names]: string }>,
    { onNone: () => Either.left("unsigned"), onSome: verify }
  );

export const firstMatch = (
  secrets: readonly string[],
  matches: (secret: string) => boolean
) => secrets.reduce((found, secret) => matches(secret) || found, false);

export const signedWith = (
  deliveryKey: string,
  signed: boolean
): SchemeResult =>
  signed ? Either.right({ deliveryKey }) : Either.left("signature");
