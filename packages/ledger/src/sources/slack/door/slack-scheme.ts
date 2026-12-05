import { isValidSignature } from "@avazal/crypto/webhooks/slack-v0";
import {
  firstMatch,
  type Scheme,
  signedWith,
  withHeaders,
} from "../../../intake/schemes/scheme";

export const slackV0: Scheme = (delivery, secrets, nowMillis) =>
  withHeaders(
    delivery.headers,
    ["x-slack-signature", "x-slack-request-timestamp"],
    ([signature, timestamp]) =>
      signedWith(
        signature,
        firstMatch(secrets, (secret) =>
          isValidSignature(
            secret,
            { rawBody: delivery.body, signature, timestamp },
            nowMillis
          )
        )
      )
  );
