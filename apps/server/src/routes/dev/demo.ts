import {
  DEMO_API_PATH,
  DemoFireRequest,
  DemoPlayRequest,
  DemoScenarioRequest,
} from "@avazal/schema/dev/demo";
import { Effect, Runtime, Schema } from "effect";
import type { DemoUnavailable } from "../../dev/demo-errors";
import {
  DEMO_PRESET_LIST,
  DEMO_SCENARIO_LIST,
  type DemoPlayer,
  makeDemoPlayer,
} from "../../dev/demo-player";
import type { DevRoutes } from "../index";

class BadRequest extends Schema.TaggedError<BadRequest>()("BadRequest", {
  reason: Schema.String,
}) {}

const body = <A, I>(schema: Schema.Schema<A, I>, request: Request) =>
  Effect.tryPromise(() => request.text()).pipe(
    Effect.flatMap((text) =>
      Schema.decodeUnknown(Schema.parseJson(schema))(text === "" ? "{}" : text)
    ),
    Effect.mapError((error) => new BadRequest({ reason: String(error) }))
  );

type Handler = (
  request: Request
) => Effect.Effect<unknown, DemoUnavailable | BadRequest>;

const handlers = (player: DemoPlayer): Readonly<Record<string, Handler>> => ({
  "GET presets": () => Effect.succeed({ presets: DEMO_PRESET_LIST }),
  "GET scenarios": () =>
    Effect.map(player.state, (state) => ({
      scenarios: DEMO_SCENARIO_LIST,
      state,
    })),
  "GET state": () => player.state,
  "POST scenario": (request: Request) =>
    Effect.flatMap(body(DemoScenarioRequest, request), ({ name }) =>
      player.select(name)
    ),
  "POST next": () => player.next,
  "POST play": (request: Request) =>
    Effect.flatMap(body(DemoPlayRequest, request), ({ intervalMs }) =>
      player.play(intervalMs)
    ),
  "POST stop": () => player.stop,
  "POST fire": (request: Request) =>
    Effect.flatMap(body(DemoFireRequest, request), player.fire),
});

export const makeDemoRoutes = Effect.gen(function* () {
  const player = yield* makeDemoPlayer;
  const run = Runtime.runPromise(yield* Effect.runtime<never>());
  return Object.fromEntries(
    Object.entries(handlers(player)).map(([key, handle]) => {
      const [method, name] = key.split(" ");
      return [
        `${method} ${DEMO_API_PATH}/${name}`,
        (request: Request) =>
          run(
            handle(request).pipe(
              Effect.map((result) => Response.json(result)),
              Effect.catchAll((error) =>
                Effect.succeed(
                  Response.json(
                    { error: error.reason },
                    { status: error._tag === "BadRequest" ? 400 : 409 }
                  )
                )
              )
            )
          ),
      ];
    })
  ) satisfies DevRoutes;
});
