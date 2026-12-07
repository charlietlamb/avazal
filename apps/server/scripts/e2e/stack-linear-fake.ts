import { LinearFake, makeLinearFake } from "@avazal/fakes/linear/linear-fake";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect, Layer } from "effect";

const port = Number(process.argv[2]);

const program = Effect.gen(function* () {
  const fake = yield* LinearFake;
  yield* Console.log(`fake linear ${fake.baseUrl}`);
  return yield* Effect.never;
});

BunRuntime.runMain(
  program.pipe(
    Effect.provide(Layer.scoped(LinearFake, makeLinearFake({ port }))),
    Effect.scoped
  )
);
