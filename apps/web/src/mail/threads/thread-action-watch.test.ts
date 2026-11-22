import { describe, expect, test } from "bun:test";
import { makeThreadActionWatch } from "@/mail/threads/thread-action-watch";

describe("makeThreadActionWatch", () => {
  test("watches a thread for two minutes after the user acts on it", () => {
    const clock = { now: 0 };
    const watch = makeThreadActionWatch(() => clock.now);
    const idle = watch.watches("mthr_1");
    watch.acted("mthr_1");
    clock.now = 119_999;
    const during = watch.watches("mthr_1");
    clock.now = 120_000;

    expect(idle).toBe(false);
    expect(during).toBe(true);
    expect(watch.watches("mthr_1")).toBe(false);
  });

  test("ignores threads the user never touched", () => {
    const watch = makeThreadActionWatch(() => 0);
    watch.acted("mthr_1");

    expect(watch.watches("mthr_2")).toBe(false);
  });
});
