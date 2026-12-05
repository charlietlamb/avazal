import { createHmac } from "node:crypto";
import { constantTimeEqual } from "@avazal/crypto/constant-time";
import { firstMatch, type Scheme, signedWith, withHeaders } from "./scheme";

export const signLinear = (secret: string, body: Uint8Array) =>
  createHmac("sha256", secret).update(body).digest("hex");

export const linear: Scheme = (delivery, secrets) =>
  withHeaders(
    delivery.headers,
    ["linear-delivery", "linear-signature"],
    ([id, signature]) =>
      signedWith(
        id,
        firstMatch(secrets, (secret) =>
          constantTimeEqual(signLinear(secret, delivery.body), signature)
        )
      )
  );
