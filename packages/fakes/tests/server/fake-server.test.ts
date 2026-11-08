import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { takeFirst } from "../../src/server/failure-queue";
import { serveFake } from "../../src/server/fake-server";

describe("fake server", () => {
  test("serves on loopback and stops with its scope", async () => {
    const { baseUrl, text } = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const served = yield* serveFake({
            port: 0,
            fetch: () => new Response("pong"),
          });
          const body = yield* Effect.promise(() =>
            fetch(served.baseUrl).then((response) => response.text())
          );
          return { baseUrl: served.baseUrl, text: body };
        })
      )
    );
    expect(text).toBe("pong");
    expect(baseUrl.startsWith("http://127.0.0.1:")).toBe(true);
    expect(
      await fetch(baseUrl).then(
        () => true,
        () => false
      )
    ).toBe(false);
  });

  test("takes only the first matching entry", () => {
    const queue = [1, 2, 3, 2];
    expect(takeFirst(queue, (entry) => entry === 2)).toBe(2);
    expect(takeFirst(queue, (entry) => entry === 5)).toBeUndefined();
    expect(queue).toEqual([1, 3, 2]);
  });
});
