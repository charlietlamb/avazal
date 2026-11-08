import { describe, expect, test } from "bun:test";
import { isOffline, makeReconnectWatch } from "@/lib/network/reconnect-watch";

const manualClock = () => {
  const queue: (() => void)[] = [];
  return {
    schedule: (run: () => void) => {
      queue.push(run);
    },
    next: async () => {
      queue.shift()?.();
      await Promise.resolve();
      await Promise.resolve();
    },
    pending: () => queue.length,
  };
};

describe("reconnect watch", () => {
  test("probes until the server answers, then reconnects once", async () => {
    const clock = manualClock();
    const answers = [false, false, true];
    let reconnects = 0;
    const watch = makeReconnectWatch({
      probe: () => Promise.resolve(answers.shift() ?? true),
      onReconnect: () => {
        reconnects += 1;
      },
      schedule: clock.schedule,
    });
    watch.start();
    watch.start();
    expect(clock.pending()).toBe(1);
    await clock.next();
    await clock.next();
    expect(reconnects).toBe(0);
    await clock.next();
    expect(reconnects).toBe(1);
    expect(watch.watching()).toBe(false);
    expect(clock.pending()).toBe(0);
  });

  test("a failing probe counts as still offline", async () => {
    const clock = manualClock();
    const watch = makeReconnectWatch({
      probe: () => Promise.reject(new Error("down")),
      onReconnect: () => undefined,
      schedule: clock.schedule,
    });
    watch.start();
    await clock.next();
    expect(watch.watching()).toBe(true);
    expect(clock.pending()).toBe(1);
  });

  test("only network and unreachable errors start the watch", () => {
    expect(isOffline("ServerUnreachable")).toBe(true);
    expect(isOffline("Network")).toBe(true);
    expect(isOffline("ServerError")).toBe(false);
  });
});
