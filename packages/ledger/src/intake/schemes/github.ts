import { createHmac } from "node:crypto";
import { constantTimeEqual } from "@avazal/crypto/constant-time";
import { firstMatch, type Scheme, signedWith, withHeaders } from "./scheme";

export const signGithub = (secret: string, body: Uint8Array) =>
  `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

export const github: Scheme = (delivery, secrets) =>
  withHeaders(
    delivery.headers,
    ["x-github-delivery", "x-hub-signature-256"],
    ([id, signature]) =>
      signedWith(
        id,
        firstMatch(secrets, (secret) =>
          constantTimeEqual(signGithub(secret, delivery.body), signature)
        )
      )
  );
