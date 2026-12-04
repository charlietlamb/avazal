import { createHmac } from "node:crypto";
import { constantTimeEqual } from "@avazal/crypto/constant-time";
import { Either, Option } from "effect";
import { firstMatch, headersOf, type Scheme, signedWith } from "./scheme";

const TOLERANCE_SECONDS = 300;
const SECRET_PREFIX = "whsec_";
const VERSION = "v1,";

const keyOf = (secret: string) =>
  Buffer.from(
    secret.startsWith(SECRET_PREFIX)
      ? secret.slice(SECRET_PREFIX.length)
      : secret,
    "base64"
  );

export const signStandardWebhook = (
  secret: string,
  id: string,
  timestamp: string,
  body: Uint8Array
) =>
  `${VERSION}${createHmac("sha256", keyOf(secret)).update(`${id}.${timestamp}.`).update(body).digest("base64")}`;

const isFresh = (timestamp: string, nowMillis: number) => {
  const seconds = Number(timestamp);
  return (
    Number.isInteger(seconds) &&
    Math.abs(nowMillis / 1000 - seconds) <= TOLERANCE_SECONDS
  );
};

export const standardWebhooks: Scheme = (delivery, secrets, nowMillis) =>
  Option.match(
    headersOf(delivery.headers, [
      "webhook-id",
      "webhook-timestamp",
      "webhook-signature",
    ]),
    {
      onNone: () => Either.left("unsigned" as const),
      onSome: ([id, timestamp, header]) => {
        if (!isFresh(timestamp, nowMillis)) {
          return Either.left("stale" as const);
        }
        const offered = header.split(" ");
        return signedWith(
          id,
          firstMatch(secrets, (secret) => {
            const expected = signStandardWebhook(
              secret,
              id,
              timestamp,
              delivery.body
            );
            return firstMatch(offered, (signature) =>
              constantTimeEqual(expected, signature)
            );
          })
        );
      },
    }
  );
