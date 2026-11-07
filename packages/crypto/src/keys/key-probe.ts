import { Effect, Redacted } from "effect";
import { orgScope } from "../scopes/scope";
import { KeyProvider } from "./key-provider";

const PROBE_SCOPE = orgScope("healthz");

export const probeKeyProvider = Effect.gen(function* () {
  const provider = yield* KeyProvider;
  const generated = yield* provider.generate(PROBE_SCOPE);
  const opened = yield* provider.unwrap(
    PROBE_SCOPE,
    generated.masterKeyId,
    generated.wrapped
  );
  const plaintext = Redacted.value(generated.plaintext);
  const reopened = Redacted.value(opened);
  const matches = reopened.equals(plaintext);
  plaintext.fill(0);
  reopened.fill(0);
  return matches;
}).pipe(Effect.withSpan("probeKeyProvider"));
