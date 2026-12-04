import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { calendarEvent } from "@avazal/db/schema";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import {
  ContactProjection,
  ContactProjectionLive,
} from "../src/services/contact-projection";
import {
  person,
  seedCalendar,
  seedEvent,
  seedMailbox,
  withOwner,
} from "../tests/seed";

const EVENTS = 1000;
const PEOPLE = 300;
const RUNS = 20;
const BUDGET_P95_MS = 250;

const percentile = (sorted: readonly number[], p: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;

const program = Effect.gen(function* () {
  const box = yield* seedMailbox("bench", "olive@acme.test");
  yield* seedCalendar(box);
  for (let index = 0; index < EVENTS; index += 1) {
    const guests = Array.from({ length: 1 + (index % 6) }, (_, offset) =>
      person(`p${(index + offset * 7) % PEOPLE}@corp${index % 23}.example`)
    );
    yield* seedEvent(box, `e${index}`, 4000 - index * 5, withOwner(...guests));
  }
  const projection = yield* ContactProjection;
  const first = performance.now();
  yield* projection.recordMeetings(box.accountId);
  const firstMs = Math.round(performance.now() - first);
  const db = yield* Database;
  const timings: number[] = [];
  for (let run = 0; run < RUNS; run += 1) {
    yield* Effect.promise(() =>
      db
        .update(calendarEvent)
        .set({ startsAt: new Date(Date.UTC(2026, 9, 1, run)) })
        .where(eq(calendarEvent.googleId, `e${run}`))
    );
    const started = performance.now();
    yield* projection.recordMeetings(box.accountId);
    timings.push(performance.now() - started);
  }
  const sorted = timings.toSorted((a, b) => a - b);
  const p95 = Math.round(percentile(sorted, 0.95));
  console.log(
    JSON.stringify({
      scenario: "meetings-projection",
      events: EVENTS,
      runs: RUNS,
      firstProjectionMs: firstMs,
      p50Ms: Math.round(percentile(sorted, 0.5)),
      p95Ms: p95,
      budgetP95Ms: BUDGET_P95_MS,
    })
  );
  if (p95 > BUDGET_P95_MS) {
    process.exitCode = 1;
  }
});

await Effect.runPromise(
  program.pipe(
    Effect.provide(
      ContactProjectionLive.pipe(
        Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
        Layer.provideMerge(TestDatabase)
      )
    ),
    Effect.scoped
  )
);
