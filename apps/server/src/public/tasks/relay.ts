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

/* Replaces a relayed dashboard error with `recover`; every other failure stays. */
const recovered = <A, B, E, R>(
  flow: Effect.Effect<A, E, R>,
  recover: (relayed: Relayed) => B
): Effect.Effect<A | B, Exclude<E, Relayed>, R> =>
  Effect.catchAll(flow, (error) =>
    isRelayed(error)
      ? Effect.succeed(recover(error))
      : Effect.fail(error as Exclude<E, Relayed>)
  );

export const relayed = <A, E, R>(flow: Effect.Effect<A, E, R>) =>
  recovered(flow, ({ response }) => response);

export const orElseRelayed = <A, B, E, R>(
  flow: Effect.Effect<A, E, R>,
  fallback: B
) => recovered(flow, () => fallback);
