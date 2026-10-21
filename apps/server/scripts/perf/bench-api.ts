import { contactsList } from "@avazal/contacts/bench/contacts-list";
import { contactsSearch } from "@avazal/contacts/bench/contacts-search";
import { GmailFake } from "@avazal/gmail-fake";
import { seedHoldDraft } from "@avazal/scheduling/hold-seed";
import { DAY, MINUTE, QUARTER } from "@avazal/scheduling/interval";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "../../tests/api-client";
import { connectWithCalendar } from "../../tests/worker-harness";

const WARMUP = 30;
const RUNS = 200;
const COWORKER = "cy@example.com";

const schedulingSuggest = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const start = (Math.floor(Date.now() / DAY) + 1) * DAY;
  yield* fake.calendar.addCalendar({
    id: COWORKER,
    summary: "Cy",
    timeZone: "UTC",
  });
  for (let index = 0; index < 500; index++) {
    const at = start + ((index * 7919) % ((14 * DAY) / QUARTER)) * QUARTER;
    yield* fake.calendar.addEvent(
      index % 5 === 0 ? COWORKER : fake.emailAddress,
      {
        summary: `Event ${index}`,
        start: { dateTime: new Date(at).toISOString() },
        end: { dateTime: new Date(at + 30 * MINUTE).toISOString() },
      }
    );
  }
  const { session } = yield* connectWithCalendar("bench-suggest");
  const client = yield* apiClient(session);
  const body = JSON.stringify({
    window: {
      start: new Date(start).toISOString(),
      end: new Date(start + 14 * DAY).toISOString(),
    },
    durationMinutes: 30,
    excludedDays: ["tuesday"],
    attendees: [COWORKER],
    theirTimeZone: "America/New_York",
  });
  const once = Effect.gen(function* () {
    const began = performance.now();
    const response = yield* client("/v1/scheduling/suggest", {
      method: "POST",
      body,
    });
    if (response.status !== 200) {
      return yield* Effect.dieMessage(`suggest responded ${response.status}`);
    }
    return performance.now() - began;
  });
  yield* Effect.repeatN(once, WARMUP - 1);
  const timings = yield* Effect.replicateEffect(once, RUNS);
  return { budgetMs: 150, timings };
}).pipe(Effect.provide(ApiHarness), Effect.scoped);

const WEEK_EVENTS = 200;

const calendarEvents = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const from = Date.UTC(2026, 10, 9, 8);
  for (let index = 0; index < WEEK_EVENTS; index++) {
    const at = from + ((index * 7919) % ((7 * DAY) / QUARTER)) * QUARTER;
    yield* fake.calendar.addEvent(fake.emailAddress, {
      summary: `Event ${index}`,
      start: { dateTime: new Date(at).toISOString() },
      end: { dateTime: new Date(at + 30 * MINUTE).toISOString() },
    });
  }
  const { session } = yield* connectWithCalendar("bench-calendar");
  const client = yield* apiClient(session);
  const query = new URLSearchParams({
    from: new Date(from).toISOString(),
    to: new Date(from + 7 * DAY).toISOString(),
    timeZone: "America/Los_Angeles",
  });
  const once = Effect.gen(function* () {
    const began = performance.now();
    const response = yield* client(`/v1/calendar/events?${query}`);
    if (response.status !== 200) {
      return yield* Effect.dieMessage(`events responded ${response.status}`);
    }
    const events = response.body as unknown[];
    if (events.length !== WEEK_EVENTS) {
      return yield* Effect.dieMessage(`events returned ${events.length}`);
    }
    return performance.now() - began;
  });
  yield* Effect.repeatN(once, WARMUP - 1);
  const timings = yield* Effect.replicateEffect(once, RUNS);
  return { budgetMs: 40, timings };
}).pipe(Effect.provide(ApiHarness), Effect.scoped);

const HOLD_RUNS = 20;

const schedulingHold = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const { accountId, session } = yield* connectWithCalendar("bench-hold");
  const client = yield* apiClient(session);
  const at = new Date();
  const start = (Math.floor(at.getTime() / DAY) + 1) * DAY;
  const slots = [0, 1, 2].map((hour) => ({
    start: new Date(start + hour * 60 * MINUTE),
    end: new Date(start + (hour * 60 + 30) * MINUTE),
    label: `Slot ${hour}`,
  }));
  const once = (run: number) =>
    Effect.gen(function* () {
      const draftId = yield* seedHoldDraft({
        accountId,
        at,
        slots,
        slug: `bench-hold-${run}`,
        toAddress: fake.emailAddress,
      });
      const began = performance.now();
      const response = yield* client("/v1/scheduling/holds", {
        method: "POST",
        body: JSON.stringify({ draftId, expiry: "3d" }),
      });
      if (response.status !== 200) {
        return yield* Effect.dieMessage(`hold responded ${response.status}`);
      }
      return performance.now() - began;
    });
  const timings = yield* Effect.forEach(
    Array.from({ length: HOLD_RUNS }, (_, run) => run),
    once
  );
  return { budgetMs: 1500, timings };
}).pipe(Effect.provide(ApiHarness), Effect.scoped);

const SCENARIOS = {
  "calendar-events": calendarEvents,
  "contacts-search": contactsSearch,
  "contacts-list": contactsList,
  "scheduling-hold": schedulingHold,
  "scheduling-suggest": schedulingSuggest,
} as const;

const isScenario = (name: string | undefined): name is keyof typeof SCENARIOS =>
  name !== undefined && Object.hasOwn(SCENARIOS, name);

const name = process.argv[2];
if (!isScenario(name)) {
  console.error(
    `usage: bun run bench:api <${Object.keys(SCENARIOS).join("|")}>`
  );
  process.exit(2);
}
const { budgetMs, timings } = await Effect.runPromise(SCENARIOS[name]);
const sorted = timings.toSorted((a, b) => a - b);
const percentile = (q: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
const p95 = percentile(0.95);
console.log(
  `${name}: p50 ${percentile(0.5).toFixed(1)}ms p95 ${p95.toFixed(1)}ms max ${percentile(1).toFixed(1)}ms (budget ${budgetMs}ms)`
);
process.exit(p95 > budgetMs ? 1 : 0);
