import { expect, test } from "bun:test";
import { keyedBatcher } from "@/lib/network/keyed-batch";

test("later arrivals share the same request concurrency limit", async () => {
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const calls: (readonly string[])[] = [];
  let active = 0;
  let peak = 0;
  const lookup = keyedBatcher(
    1,
    async (keys: readonly string[]) => {
      calls.push(keys);
      active += 1;
      peak = Math.max(peak, active);
      if (active === 2) {
        started.resolve();
      }
      await release.promise;
      active -= 1;
      return keys;
    },
    2
  );
  const first = lookup("a", "a");
  const second = lookup("b", "b");
  await started.promise;
  const third = lookup("c", "c");
  const same = lookup("c", "c");
  await new Promise((resolve) => setTimeout(resolve, 0));
  release.resolve();

  expect(await Promise.all([first, second, third, same])).toEqual([
    "a",
    "b",
    "c",
    "c",
  ]);
  expect(calls).toEqual([["a"], ["b"], ["c"]]);
  expect(peak).toBe(2);
});
