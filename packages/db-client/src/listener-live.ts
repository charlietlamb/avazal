import {
  Deferred,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Ref,
  Stream,
  SubscriptionRef,
} from "effect";
import { Client } from "pg";
import { connectionOptions } from "./connection-options";
import { DatabaseActivity } from "./database-activity";
import { DatabaseConfig } from "./database-config";
import { listenOn, pingWhileActive } from "./listen-client";
import { ListenLost } from "./listen-lost";
import { listenUrl } from "./listen-url";
import { Listener, type ListenOptions } from "./listener";
import { reconnectOnActivity } from "./reconnect-on-activity";

const CLOSE_TIMEOUT = Duration.seconds(5);

const channelsOf = (subscriptions: readonly ListenOptions[]) => [
  ...new Set(subscriptions.flatMap(({ channels }) => channels)),
];

export const ListenerLive = Layer.scoped(
  Listener,
  Effect.gen(function* () {
    const config = yield* DatabaseConfig;
    const activity = yield* DatabaseActivity;
    const scope = yield* Effect.scope;
    const lock = yield* Effect.makeSemaphore(1);
    const subscriptions = yield* Ref.make<readonly ListenOptions[]>([]);
    const connection = yield* SubscriptionRef.make(Option.none<Client>());
    const connectedBefore = yield* Ref.make(false);
    const queries = () => Effect.runSync(SubscriptionRef.get(activity));
    const subscribed = () => Effect.runSync(Ref.get(subscriptions));

    const logLost = (lost: ListenLost) =>
      Effect.logWarning("listener lost").pipe(
        Effect.annotateLogs({
          channels: channelsOf(subscribed()).join(","),
          reason: String(lost.cause),
        })
      );

    const session = Effect.gen(function* () {
      const lost = yield* Deferred.make<never, ListenLost>();
      const toLost = (cause: unknown) =>
        new ListenLost({ cause, queries: queries() });
      const lose = (cause: unknown) =>
        Deferred.unsafeDone(lost, Effect.fail(toLost(cause)));
      const client = yield* Effect.acquireRelease(
        Effect.sync(() => {
          const client = new Client({
            connectionString: Redacted.value(listenUrl(config.url)),
            ...connectionOptions,
          });
          client.on("error", lose);
          client.on("end", () => lose("connection ended"));
          client.on("notification", (message) => {
            for (const subscription of subscribed()) {
              if (subscription.channels.includes(message.channel)) {
                subscription.onNotification(message.channel, message.payload);
              }
            }
          });
          return client;
        }),
        (client) =>
          Effect.tryPromise(() => client.end()).pipe(
            Effect.timeout(CLOSE_TIMEOUT),
            Effect.ignore
          )
      );
      yield* Effect.tryPromise({
        try: () => client.connect(),
        catch: toLost,
      });
      yield* lock.withPermits(1)(
        Effect.gen(function* () {
          yield* listenOn(client, channelsOf(subscribed())).pipe(
            Effect.mapError(toLost)
          );
          yield* Effect.acquireRelease(
            SubscriptionRef.set(connection, Option.some(client)),
            () => SubscriptionRef.set(connection, Option.none())
          );
        })
      );
      yield* Effect.forkScoped(
        pingWhileActive(client, activity).pipe(
          Effect.catchAll((cause) => Effect.sync(() => lose(cause)))
        )
      );
      if (yield* Ref.getAndSet(connectedBefore, true)) {
        yield* Effect.forEach(subscribed(), ({ onReconnect }) => onReconnect, {
          discard: true,
        });
      }
      return yield* Deferred.await(lost).pipe(
        Effect.catchAll((error) =>
          logLost(error).pipe(Effect.as(error.queries))
        )
      );
    }).pipe(Effect.scoped, Effect.tapError(logLost));

    const start = yield* Effect.once(
      Effect.forkIn(reconnectOnActivity(session), scope).pipe(
        Effect.provideService(DatabaseActivity, activity)
      )
    );

    const listen = (options: ListenOptions) =>
      Effect.gen(function* () {
        yield* start;
        yield* Effect.acquireRelease(
          lock.withPermits(1)(
            Ref.update(subscriptions, (all) => [...all, options]).pipe(
              Effect.zipRight(SubscriptionRef.get(connection)),
              Effect.flatMap(
                Option.match({
                  onNone: () => Effect.void,
                  onSome: (client) =>
                    listenOn(client, options.channels).pipe(Effect.ignore),
                })
              )
            )
          ),
          () =>
            Ref.update(subscriptions, (all) =>
              all.filter((subscription) => subscription !== options)
            )
        );
        yield* connection.changes.pipe(
          Stream.filter(Option.isSome),
          Stream.take(1),
          Stream.runDrain
        );
      }).pipe(Effect.withSpan("Listener.listen"));

    return Listener.of({ listen });
  })
);
