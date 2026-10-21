import { TimeZone } from "@avazal/schema/scheduling";
import type { Busy } from "../src/domain/busy";
import { findFreeSlots } from "../src/domain/find-free-slots";
import { MINUTE } from "../src/domain/interval";
import { rankSlots } from "../src/domain/rank-slots";
import { DEFAULT_WORKING_HOURS } from "../src/domain/weekly-range";

const BUDGET_MS = 5;
const RUNS = 500;
const WARMUP = 50;
const start = Date.parse("2026-11-02T00:00Z");
const window = { start, end: start + 14 * 24 * 60 * MINUTE };
const weights: Busy["weight"][] = ["hard", "hard", "focus", "hold", "soft"];
const busy: Busy[] = Array.from({ length: 500 }, (_, index) => {
  const at = window.start + ((index * 7919) % (14 * 24 * 4)) * 15 * MINUTE;
  return {
    interval: { start: at, end: at + (15 + (index % 4) * 15) * MINUTE },
    weight: weights[index % weights.length] ?? "hard",
  };
});
const rules = {
  bufferMinutes: 10,
  focusBlocks: [],
  holds: "busy" as const,
  minimumNoticeMinutes: 240,
  timeZone: TimeZone.make("Europe/London"),
  workingHours: DEFAULT_WORKING_HOURS,
};

const once = () => {
  const { slots } = findFreeSlots({
    busy,
    now: window.start,
    request: {
      allowFocus: false,
      attendees: [],
      durationMinutes: 30,
      excludedDays: ["tuesday"],
      theirTimeZone: TimeZone.make("America/New_York"),
      window,
    },
    rules,
  });
  return rankSlots({
    busy,
    limit: 3,
    rules,
    slots,
    theirTimeZone: "America/New_York",
  });
};

for (let run = 0; run < WARMUP; run++) {
  once();
}
const times = Array.from({ length: RUNS }, () => {
  const began = performance.now();
  once();
  return performance.now() - began;
}).toSorted((a, b) => a - b);
const p = (q: number) => (times[Math.floor(q * (RUNS - 1))] ?? 0).toFixed(2);
console.log(
  `findFreeSlots+rankSlots, 500 events, 14 days: p50 ${p(0.5)}ms p95 ${p(0.95)}ms max ${p(1)}ms (budget ${BUDGET_MS}ms)`
);
if (Number(p(0.95)) > BUDGET_MS) {
  process.exit(1);
}
