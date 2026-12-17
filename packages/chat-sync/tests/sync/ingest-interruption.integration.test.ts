import { expect } from "bun:test";
import type { ChatJob } from "@avazal/chat/domain/jobs";
import { Database } from "@avazal/db/client";
import { chatMessage } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { Transient } from "@avazal/schema/providers/errors";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { Clock, Deferred, Effect, Exit, Fiber, Layer } from "effect";
import { ChatSync } from "../../src/services/chat-sync";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { connect, drainJobs, harness, signed, takeJobs } from "../harness";

const { alice, bob, general } = DEFAULT_WORKSPACE;
const enqueueGate = Effect.all({
  started: Deferred.make<void>(),
  finish: Deferred.make<void, Transient>(),
});
let gate: Effect.Effect.Success<typeof enqueueGate> | undefined;
const pauseEnqueue = (job: ChatJob) =>
  Effect.suspend(() => {
    if (job._tag !== "ChatIngest" || gate === undefined) {
      return Effect.void;
    }
    const { started, finish } = gate;
    gate = undefined;
    return Deferred.succeed(started, undefined).pipe(
      Effect.zipRight(Deferred.await(finish))
    );
  });

const delivery = (name: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const posted = yield* fake.post({
      channel: general,
      user: bob,
      text: name,
    });
    const ingest = yield* ChatIngest;
    const now = yield* Clock.currentTimeMillis;
    return {
      accept: (retry?: number) =>
        ingest.accept(SLACK_PROVIDER_ID, signed(posted.envelope, now, retry)),
      deliveryId: posted.envelope.event_id,
      ts: posted.ts,
    };
  });

const landsOnce = (deliveryId: string, ts: string) =>
  Effect.gen(function* () {
    const jobs = (yield* takeJobs).filter(
      (job) => job._tag === "ChatIngest" && job.deliveryId === deliveryId
    );
    expect(jobs).toHaveLength(1);
    const sync = yield* ChatSync;
    yield* Effect.forEach(jobs, sync.handle, { discard: true });
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ id: chatMessage.externalId })
        .from(chatMessage)
        .where(eq(chatMessage.externalId, ts))
    );
    expect(rows).toEqual([{ id: ts }]);
  });

const Connected = Layer.effectDiscard(
  Effect.gen(function* () {
    yield* connect("interrupt_ingest", alice);
    yield* drainJobs();
    const fake = yield* SlackFake;
    yield* fake.setAutoEvents(false);
  })
).pipe(
  Layer.provideMerge(
    harness(true, undefined, undefined, undefined, pauseEnqueue)
  )
);

it.live(Connected)("Slack webhook interruption", (it) => {
  it.effect(
    "a retry during a blocked claim cannot orphan the delivery when the first request disconnects",
    () =>
      Effect.gen(function* () {
        const { accept, deliveryId, ts } = yield* delivery("interrupt_claim");
        const db = yield* Database;
        yield* Effect.promise(() =>
          db.execute(sql`
              create function pause_chat_claim() returns trigger language plpgsql as $$
              begin
                perform pg_advisory_xact_lock(713);
                return new;
              end;
              $$;
              create trigger pause_chat_claim after insert on chat_deliveries
                for each row execute function pause_chat_claim();
            `)
        );
        const locked = yield* Deferred.make<void>();
        const release = yield* Deferred.make<void>();
        const blocker = yield* Effect.fork(
          Effect.promise(() =>
            db.transaction(async (tx) => {
              await tx.execute(sql`select pg_advisory_xact_lock(713)`);
              await Effect.runPromise(Deferred.succeed(locked, undefined));
              await Effect.runPromise(
                Deferred.await(release).pipe(Effect.timeout("5 seconds"))
              );
            })
          )
        );
        yield* Deferred.await(locked).pipe(Effect.timeout("3 seconds"));
        const waitForClaims = (count: number) =>
          Effect.promise(() =>
            db.execute<{ waiting: number }>(sql`
          select count(*)::int as waiting from pg_stat_activity
          where datname = current_database() and wait_event_type = 'Lock'
            and query ilike 'insert into "chat_deliveries"%'
        `)
          ).pipe(
            Effect.map(({ rows }) => rows[0]?.waiting === count),
            Effect.delay("10 millis"),
            Effect.repeat({ until: (ready) => ready, times: 100 })
          );

        const first = yield* Effect.fork(accept());
        expect(yield* waitForClaims(1)).toBe(true);
        yield* Fiber.interruptFork(first);
        const retry = yield* Effect.fork(accept(1));
        expect(
          yield* waitForClaims(2).pipe(
            Effect.ensuring(Deferred.succeed(release, undefined))
          )
        ).toBe(true);
        yield* Fiber.join(blocker);

        expect(Exit.isInterrupted(yield* Fiber.await(first))).toBe(true);
        expect((yield* Fiber.join(retry)).enqueued).toBe(0);
        expect((yield* accept(2)).enqueued).toBe(0);
        yield* landsOnce(deliveryId, ts);
      })
  );

  for (const fails of [false, true]) {
    it.effect(
      fails
        ? "an enqueue failure after disconnect releases the claim for a retry"
        : "a disconnect during enqueue still hands off the claimed delivery",
      () =>
        Effect.gen(function* () {
          const { accept, deliveryId, ts } = yield* delivery(
            fails ? "interrupt_failure" : "interrupt_enqueue"
          );
          const pending = yield* enqueueGate;
          gate = pending;
          const first = yield* Effect.fork(accept());
          yield* Deferred.await(pending.started).pipe(
            Effect.timeout("3 seconds")
          );
          yield* Fiber.interruptFork(first);
          yield* Effect.yieldNow();
          if (fails) {
            yield* Deferred.fail(
              pending.finish,
              new Transient({ reason: "queue unavailable" })
            );
          } else {
            yield* Deferred.succeed(pending.finish, undefined);
          }
          expect(Exit.isInterrupted(yield* Fiber.await(first))).toBe(true);
          expect((yield* accept(1)).enqueued).toBe(fails ? 1 : 0);
          expect((yield* accept(2)).enqueued).toBe(0);
          yield* landsOnce(deliveryId, ts);
        })
    );
  }
});
