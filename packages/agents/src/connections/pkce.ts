import { createHash, randomBytes } from "node:crypto";
import { Effect, Redacted } from "effect";

const VERIFIER_BYTES = 32;
const STATE_BYTES = 24;

const base64url = (bytes: Buffer) => bytes.toString("base64url");

export const pkce = Effect.sync(() => {
  const verifier = base64url(randomBytes(VERIFIER_BYTES));
  return {
    state: base64url(randomBytes(STATE_BYTES)),
    verifier: Redacted.make(verifier),
    challenge: base64url(createHash("sha256").update(verifier).digest()),
  };
});
