import {
  Data,
  Deferred,
  Effect,
  Redacted,
  Schedule,
  type Scope,
  SubscriptionRef,
} from "effect";
import { Client } from "pg";
import { DatabaseActivity, queryAfter } from "./activity";
import { listenUrl } from "./config";

export class ListenLost extends Data.TaggedError("ListenLost")<{
  readonly cause: unknown;
  readonly queries: number;
}> {}

export interface ListenOptions {
  readonly channels: readonly string[];
  readonly label: string;
  readonly onNotification: (
    channel: string,
    payload: string | undefined
  ) => void;
  readonly onReconnect: Effect.Effect<void>;
  readonly url: Redacted.Redacted<string>;
}

const connect = (options: ListenOptions, queries: () => number) =>
  Effect.gen(function* () {
    const lost = yield* Deferred.make<never, ListenLost>();
    const lose = (cause: unknown) =>
      Deferred.unsafeDone(
        lost,
        Effect.fail(new ListenLost({ cause, queries: queries() }))
      );
    const client = yield* Effect.acquireRelease(
      Effect.sync(() => {
        const client = new Client({
          connectionString: Redacted.value(listenUrl(options.url)),
        });
        client.on("error", lose);
        client.on("end", () => lose("connection ended"));
        client.on("notification", (message) =>
          options.onNotification(message.channel, message.payload)
        );
        return client;
      }),
      (client) => Effect.tryPromise(() => client.end()).pipe(Effect.ignore)
    );
    yield* Effect.tryPromise({
      try: async () => {
        await client.connect();
        for (const channel of options.channels) {
          await client.query(`LISTEN ${channel}`);
        }
      },
      catch: (cause) => new ListenLost({ cause, queries: queries() }),
    });
    return lost;
  });

const connectBackoff = Schedule.exponential("500 millis").pipe(
  Schedule.union(Schedule.spaced("30 seconds"))
);

const logLost = (options: ListenOptions) => (lost: ListenLost) =>
  Effect.logWarning(`${options.label} listener lost`).pipe(
    Effect.annotateLogs({
      channels: options.channels.join(","),
      reason: String(lost.cause),
    })
  );

export const reconnectOnActivity = <E, R>(
  session: Effect.Effect<number, E, R>
) =>
  session.pipe(
    Effect.retry(connectBackoff),
    Effect.flatMap(queryAfter),
    Effect.forever
  );

export const listenChannels = (
  options: ListenOptions
): Effect.Effect<void, never, Scope.Scope | DatabaseActivity> =>
  Effect.gen(function* () {
    const activity = yield* DatabaseActivity;
    const queries = () => Effect.runSync(SubscriptionRef.get(activity));
    const connected = yield* Deferred.make<void>();
    const session = Effect.gen(function* () {
      const lost = yield* connect(options, queries);
      const first = yield* Deferred.succeed(connected, undefined);
      if (!first) {
        yield* options.onReconnect;
      }
      return yield* Deferred.await(lost).pipe(
        Effect.catchAll((error) =>
          logLost(options)(error).pipe(Effect.as(error.queries))
        )
      );
    }).pipe(Effect.scoped, Effect.tapError(logLost(options)));

    yield* Effect.forkScoped(reconnectOnActivity(session));
    yield* Deferred.await(connected);
  });
