import { describe, expect, test } from "bun:test";
import { connect, createServer, type Socket } from "node:net";
import {
  Effect,
  Layer,
  Redacted,
  Ref,
  type Scope,
  SubscriptionRef,
  TestClock,
  TestContext,
} from "effect";
import { Client } from "pg";
import {
  DatabaseActivity,
  DatabaseActivityLive,
} from "../src/database-activity";
import { DatabaseConfig } from "../src/database-config";
import { Listener } from "../src/listener";
import { ListenerLive } from "../src/listener-live";

const url =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:********@127.0.0.1:5433/postgres";

const liveAt = (target: string) =>
  ListenerLive.pipe(
    Layer.provideMerge(
      Layer.merge(
        Layer.succeed(DatabaseConfig, { url: Redacted.make(target) }),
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
) => Effect.runPromise(effect.pipe(Effect.provide(liveAt(url)), Effect.scoped));

const freezableProxy = Effect.acquireRelease(
  Effect.promise(async () => {
    const database = new URL(url);
    const open: Socket[] = [];
    const server = createServer((client) => {
      const upstream = connect(Number(database.port), database.hostname);
      client.pipe(upstream);
      upstream.pipe(client);
      open.push(client, upstream);
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve)
    );
    const address = server.address();
    const proxied = new URL(url);
    proxied.port = String(typeof address === "object" ? address?.port : "");
    return {
      server,
      open,
      url: proxied.toString(),
      freeze: () => {
        for (const socket of open.splice(0)) {
          socket.unpipe();
          socket.pause();
        }
      },
    };
  }),
  ({ server, open }) =>
    Effect.sync(() => {
      for (const socket of open) {
        socket.destroy();
      }
      server.close();
    })
);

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
      yield* realSleep;
    }
    return yield* read;
  });

const realSleep = Effect.promise(() => Bun.sleep(50));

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

  test("a half-open connection is found by the liveness ping and replaced", () =>
    Effect.gen(function* () {
      const proxy = yield* freezableProxy;
      yield* Effect.gen(function* () {
        const channel = `lst_${crypto.randomUUID().replaceAll("-", "")}_a`;
        const client = yield* admin;
        const activity = yield* DatabaseActivity;
        const listener = yield* Listener;
        const watcher = yield* subscriber([channel]);
        yield* listener.listen(watcher.options);
        const touch = SubscriptionRef.update(activity, (n) => n + 1);

        proxy.freeze();
        yield* touch;
        yield* TestClock.adjust("30 seconds");
        yield* realSleep;
        expect(yield* Ref.get(watcher.reconnects)).toBe(0);
        yield* TestClock.adjust("10 seconds");
        yield* realSleep;
        yield* TestClock.adjust("5 seconds");
        yield* realSleep;
        yield* touch;

        yield* eventually(Ref.get(watcher.reconnects), (n) => n === 1);
        expect(yield* Ref.get(watcher.reconnects)).toBe(1);
        yield* notify(client, channel, "after");
        yield* eventually(Ref.get(watcher.received), (all) => all.length > 0);
        expect(yield* Ref.get(watcher.received)).toEqual([`${channel}:after`]);
      }).pipe(
        Effect.provide(liveAt(proxy.url)),
        Effect.provide(TestContext.TestContext)
      );
    }).pipe(Effect.scoped, Effect.runPromise));
});
