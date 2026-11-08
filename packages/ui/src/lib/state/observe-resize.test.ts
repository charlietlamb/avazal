import { afterEach, describe, expect, test } from "bun:test";
import { observeResize } from "@avazal/ui/lib/state/observe-resize";

const original = globalThis.ResizeObserver;
const log: string[] = [];
let notify: () => void = () => undefined;

class FakeObserver {
  constructor(callback: () => void) {
    notify = callback;
  }
  observe(target: { id: string }) {
    log.push(`observe ${target.id}`);
  }
  disconnect() {
    log.push("disconnect");
  }
}

afterEach(() => {
  globalThis.ResizeObserver = original;
  log.length = 0;
});

describe("observeResize", () => {
  test("observes every target, reports resizes and disconnects on stop", () => {
    globalThis.ResizeObserver =
      FakeObserver as unknown as typeof ResizeObserver;
    const targets = [{ id: "a" }, { id: "b" }] as unknown as Element[];
    const stop = observeResize(targets, () => log.push("resized"));
    notify();
    stop();
    expect(log).toEqual(["observe a", "observe b", "resized", "disconnect"]);
  });
});
