import {
  DEMO_PATHS,
  DemoCatalogue,
  DemoError,
  DemoFired,
  DemoStoryRequest,
  DemoStoryStarted,
  DemoTriggerRequest,
} from "@avazal/schema/dev/demo-triggers";
import { Effect, Runtime, Schema } from "effect";
import { makeDemoTriggers } from "../../dev/demo/demo-triggers";
import { json } from "../../http/json";
import type { DevRoutes } from "../index";

const BAD_REQUEST = 400;

const body = <A, I>(schema: Schema.Schema<A, I>, request: Request) =>
  Effect.tryPromise(() => request.json()).pipe(
    Effect.flatMap(Schema.decodeUnknown(schema)),
    Effect.mapError(() => ({ reason: "the request body does not match" }))
  );

const failure = (error: { readonly reason: string }) =>
  json(DemoError, { error: error.reason }, { status: BAD_REQUEST });

export const makeDemoRoutes = Effect.gen(function* () {
  const triggers = yield* makeDemoTriggers;
  const run = Runtime.runPromise(yield* Effect.runtime<never>());

  return {
    [DEMO_PATHS.catalogue]: () =>
      Promise.resolve(json(DemoCatalogue, triggers.catalogue)),
    [DEMO_PATHS.trigger]: (request) =>
      run(
        body(DemoTriggerRequest, request).pipe(
          Effect.flatMap(triggers.fire),
          Effect.match({
            onFailure: failure,
            onSuccess: (fired) => json(DemoFired, fired),
          })
        )
      ),
    [DEMO_PATHS.story]: (request) =>
      run(
        body(DemoStoryRequest, request).pipe(
          Effect.flatMap(({ story }) => triggers.story(story)),
          Effect.match({
            onFailure: failure,
            onSuccess: (started) => json(DemoStoryStarted, started),
          })
        )
      ),
  } satisfies DevRoutes;
});
