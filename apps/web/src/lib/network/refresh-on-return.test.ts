import { expect, test } from "bun:test";
import { refreshOnReturn } from "@/lib/network/refresh-on-return";

const focus = (target: EventTarget) => target.dispatchEvent(new Event("focus"));

test("every focus refreshes until the return window closes", () => {
  const target = new EventTarget();
  const closes: (() => void)[] = [];
  const delays: number[] = [];
  let refreshes = 0;
  refreshOnReturn({
    refresh: () => {
      refreshes += 1;
    },
    schedule: (run, ms) => {
      closes.push(run);
      delays.push(ms);
    },
    target,
  });
  expect(refreshes).toBe(0);
  focus(target);
  focus(target);
  expect(refreshes).toBe(2);
  for (const close of closes) {
    close();
  }
  focus(target);
  expect(refreshes).toBe(2);
  expect(delays).toEqual([600_000]);
});
