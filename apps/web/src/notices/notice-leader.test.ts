import { describe, expect, test } from "bun:test";
import { Effect, Fiber } from "effect";
import { asLeader, type NoticeLocks } from "@/notices/notice-leader";

const fakeLocks = (): NoticeLocks => {
  let held = Promise.resolve();
  return {
    request: ((_name: string, options: LockOptions, grant: () => unknown) => {
      const granted = held.then(() => {
        if (options.signal?.aborted) {
          throw new DOMException("aborted", "AbortError");
        }
        return grant();
      });
      held = granted.then(
        () => undefined,
        () => undefined
      );
      return granted;
    }) as NoticeLocks["request"],
  };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("asLeader", () => {
  test("only one tab leads, and the next takes over when it closes", async () => {
    const locks = fakeLocks();
    const leading: string[] = [];
    const tab = (name: string) =>
      Effect.runFork(
        asLeader(
          locks,
          "notices",
          Effect.zipRight(
            Effect.sync(() => leading.push(name)),
            Effect.never
          )
        )
      );
    const first = tab("first");
    const second = tab("second");
    await settle();
    expect(leading).toEqual(["first"]);
    await Effect.runPromise(Fiber.interrupt(first));
    await settle();
    expect(leading).toEqual(["first", "second"]);
    await Effect.runPromise(Fiber.interrupt(second));
  });

  test("runs straight away where the browser has no locks", async () => {
    let ran = false;
    await Effect.runPromise(
      asLeader(
        undefined,
        "notices",
        Effect.sync(() => {
          ran = true;
        })
      )
    );
    expect(ran).toBe(true);
  });
});
