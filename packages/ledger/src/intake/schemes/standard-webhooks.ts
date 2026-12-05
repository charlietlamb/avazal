import { createHmac } from "node:crypto";
import { constantTimeEqual } from "@avazal/crypto/constant-time";
import { Either, Option } from "effect";
import { firstMatch, type Scheme, signedWith, withHeaders } from "./scheme";
import { decodeSigningKey } from "./signing-key";

const TOLERANCE_SECONDS = 300;
const VERSION = "v1,";

const sign = (
  key: Uint8Array,
  id: string,
  timestamp: string,
  body: Uint8Array
) =>
  `${VERSION}${createHmac("sha256", key).update(`${id}.${timestamp}.`).update(body).digest("base64")}`;

export const signStandardWebhook = (
  secret: string,
  id: string,
  timestamp: string,
  body: Uint8Array
) => sign(Option.getOrThrow(decodeSigningKey(secret)), id, timestamp, body);

const isFresh = (timestamp: string, nowMillis: number) => {
  const seconds = Number(timestamp);
  return (
    Number.isInteger(seconds) &&
    Math.abs(nowMillis / 1000 - seconds) <= TOLERANCE_SECONDS
  );
};

export const standardWebhooks: Scheme = (delivery, secrets, nowMillis) =>
  withHeaders(
    delivery.headers,
    ["webhook-id", "webhook-timestamp", "webhook-signature"],
    ([id, timestamp, header]) => {
      if (!isFresh(timestamp, nowMillis)) {
        return Either.left("stale");
      }
      const offered = header.split(" ");
      return signedWith(
        id,
        firstMatch(secrets, (secret) =>
          Option.match(decodeSigningKey(secret), {
            onNone: () => false,
            onSome: (key) => {
              const expected = sign(key, id, timestamp, delivery.body);
              return firstMatch(offered, (signature) =>
                constantTimeEqual(expected, signature)
              );
            },
          })
        )
      );
    }
  );
