import { GmailFake } from "@avazal/gmail-fake";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "../../tests/api-client";
import { connectWithCalendar } from "../../tests/worker-harness";

const DAY = 86_400_000;
const MINUTE = 60_000;
const WARMUP = 30;
const RUNS = 200;
const COWORKER = "cy@example.com";

const schedulingSuggest = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const today = Date.UTC(
    new Date().getUTCFullYear(),
    new Date().getUTCMonth(),
    new Date().getUTCDate()
  );
  const start = today + DAY;
  yield* fake.calendar.addCalendar({
    id: COWORKER,
    summary: "Cy",
    timeZone: "UTC",
  });
  for (let index = 0; index < 500; index++) {
    const at = start + ((index * 7919) % (14 * 24 * 4)) * 15 * MINUTE;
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
  const times = (yield* Effect.replicateEffect(once, RUNS)).toSorted(
    (a, b) => a - b
  );
  const p = (q: number) => (times[Math.floor(q * (RUNS - 1))] ?? 0).toFixed(1);
  return { budgetMs: 150, p50: p(0.5), p95: p(0.95), max: p(1) };
});

const SCENARIOS = { "scheduling-suggest": schedulingSuggest } as const;

const DELEGATED: Record<string, string> = {
  "contacts-search": "bench:contacts-search",
};

const name = process.argv[2] as keyof typeof SCENARIOS | undefined;
const delegated = name ? DELEGATED[name] : undefined;
if (name && delegated) {
  const child = Bun.spawnSync(["bun", "run", delegated], {
    stdio: ["inherit", "inherit", "inherit"],
  });
  process.exit(child.exitCode);
}
const scenario = name ? SCENARIOS[name] : undefined;
if (!scenario) {
  const names = [...Object.keys(SCENARIOS), ...Object.keys(DELEGATED)];
  console.error(`usage: bun run bench:api <${names.join("|")}>`);
  process.exit(2);
}
const result = await Effect.runPromise(
  scenario.pipe(Effect.provide(ApiHarness), Effect.scoped)
);
console.log(
  `${name}: p50 ${result.p50}ms p95 ${result.p95}ms max ${result.max}ms (budget ${result.budgetMs}ms)`
);
process.exit(Number(result.p95) > result.budgetMs ? 1 : 0);
