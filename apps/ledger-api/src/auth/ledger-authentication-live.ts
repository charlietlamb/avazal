import { operationName, operationNamed } from "@avazal/ledger/api/catalog";
import { LedgerAuthentication } from "@avazal/ledger/api/ledger-authentication";
import {
  PersonRequired,
  ScopeRequired,
} from "@avazal/ledger/schema/api-errors";
import { HttpRouter, HttpServerRequest } from "@effect/platform";
import { Effect, Layer } from "effect";
import { Callers } from "./callers";

export const LedgerAuthenticationLive = Layer.effect(
  LedgerAuthentication,
  Effect.map(Callers, (callers) =>
    Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      const { route } = yield* HttpRouter.RouteContext;
      const operation = operationNamed(operationName(route.path));
      const caller = yield* callers.resolve(new Headers(request.headers));
      const { personOnly, scope } = yield* Effect.orDie(operation);
      if (caller.credential !== "session" && personOnly) {
        return yield* new PersonRequired({
          hint: "Only a signed-in person can call this, from the Avazal web app. Keys and agents can't.",
        });
      }
      if (scope !== null && !caller.scopes.includes(scope)) {
        return yield* new ScopeRequired({
          scope,
          hint: `This credential is missing the ${scope} scope. Create a key with it in Settings → API keys, or reconnect and grant it.`,
        });
      }
      return caller;
    }).pipe(
      Effect.tapError((error) =>
        Effect.logInfo("ledger request rejected").pipe(
          Effect.annotateLogs({ reason: error._tag })
        )
      ),
      Effect.withSpan("LedgerAuthentication")
    )
  )
);
