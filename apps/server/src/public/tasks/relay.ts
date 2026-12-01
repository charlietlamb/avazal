import { HttpServerResponse } from "@effect/platform";
import { Data, Effect } from "effect";
import { delegate } from "../delegate";
import type { InternalClient } from "../internal-api";

class Relayed extends Data.TaggedError("Relayed")<{
  readonly response: HttpServerResponse.HttpServerResponse;
}> {}

/* Runs one dashboard call as the member; an error response from the dashboard ends the flow and is handed back by `relayed`. */
export const call = <A, E>(
  request: (client: InternalClient) => Effect.Effect<A, E>
) =>
  Effect.flatMap(delegate(request), (result) =>
    HttpServerResponse.isServerResponse(result)
      ? Effect.fail(new Relayed({ response: result }))
      : Effect.succeed(result)
  );

export const relayed = <A, E, R>(flow: Effect.Effect<A, E, R>) =>
  Effect.catchTag(flow, "Relayed", ({ response }) => Effect.succeed(response));

export type { Relayed };
