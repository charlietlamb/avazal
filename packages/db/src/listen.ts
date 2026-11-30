import {
  Context,
  Data,
  Deferred,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Ref,
  Schedule,
  type Scope,
  Stream,
  SubscriptionRef,
} from "effect";
import { Client } from "pg";
import { DatabaseActivity, queryAfter } from "./activity";
import { connectionOptions, DatabaseConfig, listenUrl } from "./config";

export class ListenLost extends Data.TaggedError("ListenLost")<{
  readonly cause: unknown;
  readonly queries: number;
}> {}

export interface ListenOptions {
  readonly channels: readonly string[];
  readonly onNotification: (
    channel: string,
    payload: string | undefined
  ) => void;
  readonly onReconnect: Effect.Effect<void>;
}

export class Listener extends Context.Tag("@avazal/db/Listener")<
  Listener,
  {
    readonly listen: (
      options: ListenOptions
    ) => Effect.Effect<void, never, Scope.Scope>;
  }
>() {}

const connectBackoff = Schedule.exponential("500 millis").pipe(
  Schedule.union(Schedule.spaced("30 seconds"))
);

const PING_INTERVAL = Duration.seconds(30);
const QUERY_TIMEOUT = Duration.seconds(10);
const CLOSE_TIMEOUT = Duration.seconds(5);

export const reconnectOnActivity = <E, R>(
  session: Effect.Effect<number, E, R>
) =>
  session.pipe(
    Effect.retry(connectBackoff),
    Effect.flatMap(queryAfter),
    Effect.forever
  );

const channelsOf = (subscriptions: readonly ListenOptions[]) => [
  ...new Set(subscriptions.flatMap(({ channels }) => channels)),
];

const listenOn = (client: Client, channels: readonly string[]) =>
  Effect.tryPromise(async () => {
    for (const channel of channels) {
      await client.query(`LISTEN ${channel}`);
    }
  }).pipe(Effect.timeout(QUERY_TIMEOUT));

const pingWhileActive = (
  client: Client,
  activity: SubscriptionRef.SubscriptionRef<number>
) =>
  Effect.gen(function* () {
    const seen = yield* Ref.make(yield* SubscriptionRef.get(activity));
    yield* Effect.gen(function* () {
      const now = yield* SubscriptionRef.get(activity);
      if (now !== (yield* Ref.getAndSet(seen, now))) {
        yield* Effect.tryPromise(() => client.query("SELECT 1")).pipe(
          Effect.timeout(QUERY_TIMEOUT)
        );
      }
    }).pipe(Effect.repeat(Schedule.spaced(PING_INTERVAL)));
  });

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
