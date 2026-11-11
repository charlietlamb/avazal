import { CurrentMember } from "@avazal/schema/principal";
import { HttpClientError, HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";
import { DelegatedMember } from "./delegated-member";
import { InternalApi, type InternalClient } from "./internal-api";

const passthrough = (error: HttpClientError.ResponseError) =>
  Effect.map(error.response.text, (body) =>
    HttpServerResponse.text(body, {
      status: error.response.status,
      contentType: error.response.headers["content-type"] ?? "application/json",
    })
  );

/* Runs the dashboard handler in-process as the key's member, so the public API shares every rule, side effect and error the dashboard has. */
export const delegate = <A, E>(
  call: (client: InternalClient) => Effect.Effect<A, E>
) =>
  Effect.gen(function* () {
    const member = yield* CurrentMember;
    const client = yield* InternalApi;
    return yield* call(client).pipe(
      Effect.provideService(DelegatedMember, member)
    );
  }).pipe(
    Effect.catchAll((error) =>
      error instanceof HttpClientError.ResponseError
        ? Effect.orDie(passthrough(error))
        : Effect.die(error)
    )
  );

/* Shapes a delegated result for the public API while letting the dashboard's own error responses through untouched. */
export const delegateWith = <A, E, B>(
  call: (client: InternalClient) => Effect.Effect<A, E>,
  shape: (result: A) => B
) =>
  Effect.map(delegate(call), (result) =>
    HttpServerResponse.isServerResponse(result) ? result : shape(result)
  );
