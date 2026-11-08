import { expect, test } from "bun:test";
import { eventShape } from "@/calendar/events/event-shape";

test.each([
  [5, "bar"],
  [10, "line"],
  [15, "line"],
  [20, "line"],
  [30, "stack"],
  [120, "stack"],
] as const)("%d minutes is a %s", (minutes, density) => {
  expect(eventShape(minutes).density).toBe(density);
});

test("a 10 minute event uses the small title, 15 minutes doesn't", () => {
  expect(eventShape(10).small).toBe(true);
  expect(eventShape(15).small).toBe(false);
});
