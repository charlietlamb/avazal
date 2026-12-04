import { Listener, type ListenOptions } from "@avazal/db-client/listener";
import { Context, Deferred, Effect, Layer } from "effect";

export class ListenerScript extends Context.Tag("test/ListenerScript")<
  ListenerScript,
  {
    readonly listening: Deferred.Deferred<ListenOptions>;
    readonly proceed: Deferred.Deferred<void>;
  }
>() {}

export const ScriptedListener = Layer.effectContext(
  Effect.gen(function* () {
    const listening = yield* Deferred.make<ListenOptions>();
    const proceed = yield* Deferred.make<void>();
    return Context.make(ListenerScript, { listening, proceed }).pipe(
      Context.add(
        Listener,
        Listener.of({
          listen: (options) =>
            Deferred.succeed(listening, options).pipe(
              Effect.zipRight(Deferred.await(proceed))
            ),
        })
      )
    );
  })
);
