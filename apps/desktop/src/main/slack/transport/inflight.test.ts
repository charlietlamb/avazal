import { describe, expect, test } from "bun:test";
import { makeInflight } from "./inflight";

const deferred = <A>() => {
  let resolve: (value: A) => void = () => undefined;
  const promise = new Promise<A>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

describe("inflight", () => {
  test("a second caller joins the running work for its key", async () => {
    const inflight = makeInflight<string>();
    const work = deferred<string>();
    let starts = 0;
    const start = () => {
      starts += 1;
      return work.promise;
    };
    const first = inflight.run("T1", start);
    const second = inflight.run("T1", start);
    work.resolve("done");
    expect([await first, await second, starts]).toEqual(["done", "done", 1]);
  });

  test("work starts again once the last run settles", async () => {
    const inflight = makeInflight<number>();
    let starts = 0;
    const start = () => {
      starts += 1;
      return Promise.resolve(starts);
    };
    await inflight.run("T1", start);
    expect(await inflight.run("T1", start)).toBe(2);
  });

  test("after clear a caller starts fresh and the old run cannot evict it", async () => {
    const inflight = makeInflight<string>();
    const old = deferred<string>();
    const fresh = deferred<string>();
    const first = inflight.run("T1", () => old.promise);
    inflight.clear();
    const second = inflight.run("T1", () => fresh.promise);
    old.resolve("old");
    await first;
    expect(inflight.run("T1", () => Promise.resolve("third"))).toBe(second);
    fresh.resolve("fresh");
    expect(await second).toBe("fresh");
  });
});
