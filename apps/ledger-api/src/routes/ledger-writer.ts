import type { CallerShape } from "@avazal/ledger/api/caller";
import { doorRefusals, refusal } from "@avazal/ledger/intake/door-route";
import {
  CredentialRefused,
  ScopeRequired,
} from "@avazal/ledger/schema/api-errors";
import { HttpServerRequest, type HttpServerResponse } from "@effect/platform";
import { Effect, Either } from "effect";
import { Callers } from "../auth/callers";

const runRefused = new CredentialRefused({
  hint: "Agent run credentials cannot manage sources. Use an API key, an OAuth token or a signed-in session.",
});

const writeRequired = new ScopeRequired({
  scope: "ledger:write",
  hint: "Needs ledger:write",
});

const writer: Effect.Effect<
  Either.Either<CallerShape, HttpServerResponse.HttpServerResponse>,
  never,
  Callers | HttpServerRequest.HttpServerRequest
> = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const callers = yield* Callers;
  const caller = yield* callers.resolve(new Headers(request.headers));
  if (caller.credential === "run") {
    return Either.left(refusal(403, runRefused));
  }
  if (!caller.scopes.includes("ledger:write")) {
    return Either.left(refusal(403, writeRequired));
  }
  return Either.right(caller);
}).pipe(
  Effect.catchTags({
    KeyRequired: (error) => Effect.succeed(Either.left(refusal(401, error))),
    StoreUnavailable: (error) =>
      Effect.map(doorRefusals.StoreUnavailable(error), Either.left),
  })
);

export const asWriter = <E, R>(
  use: (
    caller: CallerShape
  ) => Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>
) =>
  Effect.flatMap(
    writer,
    Either.match({ onLeft: Effect.succeed, onRight: use })
  );

export const asAdmin = <E, R>(
  use: (
    caller: CallerShape
  ) => Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>
) =>
  asWriter((caller) =>
    caller.role === "member"
      ? Effect.succeed(
          refusal(403, { error: "forbidden", hint: "Needs an org admin" })
        )
      : use(caller)
  );
