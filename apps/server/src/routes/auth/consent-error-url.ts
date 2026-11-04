import { Auth, consentErrorUrl } from "@avazal/auth";
import { Effect, Runtime } from "effect";
import type { ErrorUrlOf } from "./handler";

export const makeConsentErrorUrlOf = Effect.gen(function* () {
  const auth = yield* Auth;
  const runPromise = Runtime.runPromise(yield* Effect.runtime<never>());
  const errorUrlOf: ErrorUrlOf = (state) =>
    runPromise(
      Effect.tryPromise(() => consentErrorUrl(auth, state)).pipe(
        Effect.tapErrorCause((cause) =>
          Effect.logWarning("consent error url lookup failed", cause)
        ),
        Effect.orElseSucceed(() => undefined)
      )
    );
  return errorUrlOf;
});
