import { isValidSignature } from "@avazal/crypto/webhooks/slack-v0";
import { Either, Option } from "effect";
import {
  firstMatch,
  headersOf,
  type Scheme,
  signedWith,
} from "../../../intake/schemes/scheme";

export const slackV0: Scheme = (delivery, secrets, nowMillis) =>
  Option.match(
    headersOf(delivery.headers, [
      "x-slack-signature",
      "x-slack-request-timestamp",
    ]),
    {
      onNone: () => Either.left("unsigned" as const),
      onSome: ([signature, timestamp]) =>
        signedWith(
          signature,
          firstMatch(secrets, (secret) =>
            isValidSignature(
              secret,
              { rawBody: delivery.body, signature, timestamp },
              nowMillis
            )
          )
        ),
    }
  );
