import { Headers } from "@effect/platform";
import { Effect, Redacted } from "effect";
import { signGithub } from "../../src/intake/schemes/github";
import { IntakeStore } from "../../src/intake/store/intake-store";

const SECRET = "github-webhook-secret";

const encoder = new TextEncoder();

export const githubSource = (orgId: string) =>
  Effect.flatMap(IntakeStore, (store) =>
    store.createSource(orgId, {
      kind: "github",
      name: "acme/shop",
      createdBy: "key_test",
      secrets: [{ value: Redacted.make(SECRET) }],
    })
  );

export const signedGithub = (
  event: string,
  body: unknown,
  guid: string,
  secret = SECRET
) => {
  const bytes = encoder.encode(JSON.stringify(body));
  return {
    body: bytes,
    headers: Headers.fromInput({
      "x-github-event": event,
      "x-github-delivery": guid,
      "x-hub-signature-256": signGithub(secret, bytes),
    }),
  };
};
