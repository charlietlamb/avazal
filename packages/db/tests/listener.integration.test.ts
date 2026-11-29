import { describe, expect, test } from "bun:test";
import {
  Effect,
  Layer,
  Redacted,
  Ref,
  type Scope,
  SubscriptionRef,
} from "effect";
import { Client } from "pg";
import { DatabaseActivity, DatabaseActivityLive } from "../src/activity";
import { DatabaseConfig } from "../src/config";
import { Listener, ListenerLive } from "../src/listen";

const url =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:********@127.0.0.1:5433/postgres";

const Live = ListenerLive.pipe(
  Layer.provideMerge(
    Layer.merge(
      Layer.succeed(DatabaseConfig, { url: Redacted.make(url) }),
      DatabaseActivityLive
    )
  )
);

const admin = Effect.acquireRelease(
  Effect.promise(async () => {
    const client = new Client({ connectionString: url });
    await client.connect();
    return client;
  }),
  (client) => Effect.promise(() => client.end())
);

const run = <A>(
  effect: Effect.Effect<A, never, Listener | DatabaseActivity | Scope.Scope>
) => Effect.runPromise(effect.pipe(Effect.provide(Live), Effect.scoped));

const subscriber = (channels: readonly string[]) =>
  Effect.gen(function* () {
    const received = yield* Ref.make<readonly string[]>([]);
    const reconnects = yield* Ref.make(0);
    const options = {
      channels,
      onNotification: (channel: string, payload: string | undefined) =>
        Effect.runSync(
          Ref.update(received, (all) => [...all, `${channel}:${payload}`])
        ),
      onReconnect: Ref.update(reconnects, (n) => n + 1),
    };
    return { options, received, reconnects };
  });

const listening = (prefix: string, client: Client) =>
  Effect.promise(async () => {
    const { rows } = await client.query(
      "SELECT count(*)::int AS count FROM pg_stat_activity WHERE query LIKE $1",
      [`LISTEN ${prefix}%`]
    );
    return rows[0].count as number;
  });

const notify = (client: Client, channel: string, payload: string) =>
  Effect.promise(() =>
    client.query("SELECT pg_notify($1, $2)", [channel, payload])
  );

const eventually = <A>(read: Effect.Effect<A>, accept: (value: A) => boolean) =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < 100; attempt++) {
      const value = yield* read;
      if (accept(value)) {
        return value;
      }
      yield* Effect.sleep("50 millis");
    }
    return yield* read;
  });

describe("Listener", () => {
  test("routes several channels over one connection to the right subscriber", () =>
    run(
      Effect.gen(function* () {
        const prefix = `lst_${crypto.randomUUID().replaceAll("-", "")}_`;
        const [a, b, c] = ["a", "b", "c"].map((name) => `${prefix}${name}`);
        const client = yield* admin;
        const listener = yield* Listener;
        const first = yield* subscriber([a, b]);
        const second = yield* subscriber([c]);
        yield* listener.listen(first.options);
        yield* listener.listen(second.options);

        expect(yield* listening(prefix, client)).toBe(1);

        yield* notify(client, a, "1");
        yield* notify(client, c, "2");
        yield* notify(client, b, "3");

        yield* eventually(Ref.get(first.received), (all) => all.length === 2);
        expect(yield* Ref.get(first.received)).toEqual([`${a}:1`, `${b}:3`]);
        expect(yield* Ref.get(second.received)).toEqual([`${c}:2`]);
        expect(yield* Ref.get(first.reconnects)).toBe(0);
      })
    ));

  test("re-listens every channel and tells every subscriber after a dropped connection", () =>
    run(
      Effect.gen(function* () {
        const prefix = `lst_${crypto.randomUUID().replaceAll("-", "")}_`;
        const [a, b] = ["a", "b"].map((name) => `${prefix}${name}`);
        const client = yield* admin;
        const activity = yield* DatabaseActivity;
        const listener = yield* Listener;
        const first = yield* subscriber([a]);
        const second = yield* subscriber([b]);
        yield* listener.listen(first.options);
        yield* listener.listen(second.options);

        yield* Effect.promise(() =>
          client.query(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE query LIKE $1",
            [`LISTEN ${prefix}%`]
          )
        );
        yield* Effect.sleep("300 millis");
        yield* SubscriptionRef.update(activity, (n) => n + 1);

        yield* eventually(
          Effect.all([Ref.get(first.reconnects), Ref.get(second.reconnects)]),
          ([x, y]) => x === 1 && y === 1
        );
        expect(yield* listening(prefix, client)).toBe(1);

        yield* notify(client, a, "after");
        yield* notify(client, b, "after");
        yield* eventually(
          Effect.all([Ref.get(first.received), Ref.get(second.received)]),
          ([x, y]) => x.length === 1 && y.length === 1
        );
        expect(yield* Ref.get(first.received)).toEqual([`${a}:after`]);
        expect(yield* Ref.get(second.received)).toEqual([`${b}:after`]);
      })
    ));

  test("a subscriber that joins a live connection is listened to without a reconnect", () =>
    run(
      Effect.gen(function* () {
        const prefix = `lst_${crypto.randomUUID().replaceAll("-", "")}_`;
        const [a, b] = ["a", "b"].map((name) => `${prefix}${name}`);
        const client = yield* admin;
        const listener = yield* Listener;
        const first = yield* subscriber([a]);
        const late = yield* subscriber([b]);
        yield* listener.listen(first.options);
        yield* listener.listen(late.options);

        yield* notify(client, b, "late");
        yield* eventually(Ref.get(late.received), (all) => all.length === 1);
        expect(yield* Ref.get(late.received)).toEqual([`${b}:late`]);
        expect(yield* Ref.get(late.reconnects)).toBe(0);
        expect(yield* listening(prefix, client)).toBe(1);
      })
    ));
});
