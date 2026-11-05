import { Data, Deferred, Effect, Redacted, Schedule, type Scope } from "effect";
import { Client } from "pg";
import { listenUrl } from "./config";

export class ListenLost extends Data.TaggedError("ListenLost")<{
  readonly cause: unknown;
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

const lose = (lost: Deferred.Deferred<never, ListenLost>, cause: unknown) =>
  Deferred.unsafeDone(lost, Effect.fail(new ListenLost({ cause })));

const connect = (options: ListenOptions) =>
  Effect.gen(function* () {
    const lost = yield* Deferred.make<never, ListenLost>();
    const client = yield* Effect.acquireRelease(
      Effect.sync(() => {
        const client = new Client({
          connectionString: Redacted.value(listenUrl(options.url)),
        });
        client.on("error", (cause) => lose(lost, cause));
        client.on("end", () => lose(lost, "connection ended"));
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
      catch: (cause) => new ListenLost({ cause }),
    });
    return lost;
  });

export const listenChannels = (
  options: ListenOptions
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    const connected = yield* Deferred.make<void>();
    const session = Effect.gen(function* () {
      const lost = yield* connect(options);
      const first = yield* Deferred.succeed(connected, undefined);
      if (!first) {
        yield* options.onReconnect;
      }
      return yield* Deferred.await(lost);
    }).pipe(Effect.scoped);

    yield* Effect.forkScoped(
      session.pipe(
        Effect.tapError((lost) =>
          Effect.logWarning(`${options.label} listener lost`).pipe(
            Effect.annotateLogs({
              channels: options.channels.join(","),
              reason: String(lost.cause),
            })
          )
        ),
        Effect.retry(Schedule.spaced("1 second"))
      )
    );
    yield* Deferred.await(connected);
  });
