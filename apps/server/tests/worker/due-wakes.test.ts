import { expect, test } from "bun:test";
import { Duration, Option } from "effect";
import { delayUntilDue } from "../../src/worker/due-wakes";

const now = new Date("2026-11-21T00:00:00Z");
const at = (seconds: number) => new Date(now.getTime() + seconds * 1000);

test("sleeps until nudged when nothing is due", () => {
  expect(delayUntilDue(now, "5 seconds", [])).toEqual(Option.none());
  expect(delayUntilDue(now, "5 seconds", [null, undefined])).toEqual(
    Option.none()
  );
});

test("sleeps until the earliest due time", () => {
  expect(delayUntilDue(now, "5 seconds", [at(300), null, at(60)])).toEqual(
    Option.some(Duration.seconds(60))
  );
});

test("never sleeps less than the floor", () => {
  expect(delayUntilDue(now, "5 seconds", [at(-2), at(1)])).toEqual(
    Option.some(Duration.seconds(5))
  );
});

test("backs off as long as overdue work stays stuck", () => {
  expect(delayUntilDue(now, "5 seconds", [at(-120), at(600)])).toEqual(
    Option.some(Duration.seconds(120))
  );
  expect(delayUntilDue(now, "5 seconds", [at(-86_400)])).toEqual(
    Option.some(Duration.minutes(30))
  );
});
