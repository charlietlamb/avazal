import { HttpServerResponse } from "@effect/platform";
import { Data, Effect } from "effect";
import { delegate } from "../delegate";
import type { InternalClient } from "../internal-api";

export class Relayed extends Data.TaggedError("Relayed")<{
  readonly response: HttpServerResponse.HttpServerResponse;
}> {}

const isRelayed = (error: unknown): error is Relayed =>
  error instanceof Relayed;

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
  Effect.catchIf(flow, isRelayed, ({ response }) => Effect.succeed(response));

export const orElseRelayed = <A, B, E, R>(
  flow: Effect.Effect<A, E, R>,
  fallback: B
) => Effect.catchIf(flow, isRelayed, () => Effect.succeed(fallback));
