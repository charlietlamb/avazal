import { Effect, Redacted } from "effect";
import { type KeyScope, orgScope } from "../scopes/scope";
import { KeyProvider } from "./key-provider";

export const probeKeyScope = (scope: KeyScope) =>
  Effect.gen(function* () {
    const provider = yield* KeyProvider;
    const generated = yield* provider.generate(scope);
    const opened = yield* provider.unwrap(
      scope,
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

export const probeKeyProvider = probeKeyScope(orgScope("healthz"));
