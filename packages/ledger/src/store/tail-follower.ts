import type { Listener } from "@avazal/db-client/listener";
import { type Context, Duration, Effect, Queue, Schedule } from "effect";
import { TAIL_CHANNEL } from "./watermark";

const DRAIN_EVERY = Duration.seconds(30);

export const followChannel = <A, E, R>(
  listener: Context.Tag.Service<typeof Listener>,
  channel: string,
  drain: Effect.Effect<A, E, R>,
  failure: string
) =>
  Effect.scoped(
    Effect.gen(function* () {
      const wakes = yield* Queue.sliding<void>(1);
      yield* listener.listen({
        channels: [channel],
        onNotification: () => Queue.unsafeOffer(wakes, undefined),
        onReconnect: Queue.offer(wakes, undefined),
      });
      yield* Effect.forkScoped(
        Effect.repeat(
          Queue.offer(wakes, undefined),
          Schedule.spaced(DRAIN_EVERY)
        )
      );
      return yield* Effect.forever(
        Effect.zipRight(
          Queue.take(wakes),
          Effect.catchAll(drain, (error) => Effect.logWarning(failure, error))
        )
      );
    })
  );

export const followTail = <A, E, R>(
  listener: Context.Tag.Service<typeof Listener>,
  catchUp: Effect.Effect<A, E, R>,
  failure: string
) => followChannel(listener, TAIL_CHANNEL, catchUp, failure);
