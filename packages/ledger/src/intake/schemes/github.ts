import { createHmac } from "node:crypto";
import { constantTimeEqual } from "@avazal/crypto/constant-time";
import { Either, Option } from "effect";
import { firstMatch, headersOf, type Scheme, signedWith } from "./scheme";

export const signGithub = (secret: string, body: Uint8Array) =>
  `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

export const github: Scheme = (delivery, secrets) =>
  Option.match(
    headersOf(delivery.headers, ["x-github-delivery", "x-hub-signature-256"]),
    {
      onNone: () => Either.left("unsigned" as const),
      onSome: ([id, signature]) =>
        signedWith(
          id,
          firstMatch(secrets, (secret) =>
            constantTimeEqual(signGithub(secret, delivery.body), signature)
          )
        ),
    }
  );
