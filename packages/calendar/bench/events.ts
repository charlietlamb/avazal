import { GmailFake } from "@avazal/gmail-fake";
import { Effect, Layer } from "effect";
import {
  CalendarReads,
  CalendarReadsLive,
} from "../src/services/calendar-reads";
import { CalendarSync } from "../src/services/calendar-sync";
import { CalendarHarness, connectAccount } from "../tests/calendar-harness";

const EVENTS = 200;
const QUERIES = 500;
const BUDGET_P95_MS = 40;
const WEEK_MS = 7 * 86_400_000;
const FROM = new Date("2026-11-09T08:00:00Z");
const TO = new Date(FROM.getTime() + WEEK_MS);
const TIME_ZONE = "America/Los_Angeles";

const percentile = (sorted: readonly number[], fraction: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))] ??
  0;

const program = Effect.gen(function* () {
  const fake = yield* GmailFake;
  for (let index = 0; index < EVENTS; index += 1) {
    const start = FROM.getTime() + index * (WEEK_MS / EVENTS);
    yield* fake.calendar.addEvent(fake.emailAddress, {
      summary: `Busy ${index}`,
      start: { dateTime: new Date(start).toISOString() },
      end: { dateTime: new Date(start + 30 * 60_000).toISOString() },
    });
  }
  const { accountId, organizationId, userId } =
    yield* connectAccount("calendar-bench");
  yield* (yield* CalendarSync).backfill(accountId);
  const reads = yield* CalendarReads;
  const viewer = { organizationId, userId };
  const range = { from: FROM, to: TO, timeZone: TIME_ZONE };
  const first = yield* reads.events(viewer, range);
  if (first.length !== EVENTS) {
    return yield* Effect.die(`expected ${EVENTS} events, got ${first.length}`);
  }
  const timings: number[] = [];
  for (let index = 0; index < QUERIES; index += 1) {
    const started = performance.now();
    yield* reads.events(viewer, range);
    timings.push(performance.now() - started);
  }
  timings.sort((left, right) => left - right);
  const p95 = Math.round(percentile(timings, 0.95) * 100) / 100;
  console.log(
    JSON.stringify({
      scenario: "calendar-events",
      events: EVENTS,
      queries: QUERIES,
      p50Ms: Math.round(percentile(timings, 0.5) * 100) / 100,
      p95Ms: p95,
      budgetP95Ms: BUDGET_P95_MS,
    })
  );
  if (p95 > BUDGET_P95_MS) {
    process.exitCode = 1;
  }
});

export const calendarEvents = program.pipe(
  Effect.provide(CalendarReadsLive.pipe(Layer.provideMerge(CalendarHarness))),
  Effect.scoped
);
