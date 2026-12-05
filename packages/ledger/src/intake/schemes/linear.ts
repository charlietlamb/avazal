import { createHmac } from "node:crypto";
import { constantTimeEqual } from "@avazal/crypto/constant-time";
import { Either, Option } from "effect";
import { firstMatch, headersOf, type Scheme, signedWith } from "./scheme";

export const signLinear = (secret: string, body: Uint8Array) =>
  createHmac("sha256", secret).update(body).digest("hex");

export const linear: Scheme = (delivery, secrets) =>
  Option.match(
    headersOf(delivery.headers, ["linear-delivery", "linear-signature"]),
    {
      onNone: () => Either.left("unsigned" as const),
      onSome: ([id, signature]) =>
        signedWith(
          id,
          firstMatch(secrets, (secret) =>
            constantTimeEqual(signLinear(secret, delivery.body), signature)
          )
        ),
    }
  );
