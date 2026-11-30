import { describe, expect, test } from "bun:test";
import { type Duration, Effect } from "effect";
import { makeDrain } from "../../src/http/drain";

const serve = (deadline: Duration.DurationInput) => {
  const { promise: released, resolve: release } = Promise.withResolvers<void>();
  const { track, drain } = makeDrain(deadline);
  const server = Bun.serve({
    port: 0,
    fetch: track(async (request) => {
      if (new URL(request.url).pathname === "/slow") {
        await released;
      }
      return new Response("done");
    }),
  });
  return {
    url: server.url,
    release: () => release(),
    drained: () => Effect.runPromise(drain(server)),
    close: () => server.stop(true),
  };
};

describe("drain", () => {
  test("refuses new connections and finishes in-flight requests", async () => {
    const { url, release, drained } = serve("5 seconds");
    const inFlight = fetch(new URL("/slow", url));
    await Bun.sleep(20);
    let done = false;
    const stopped = drained().then(() => {
      done = true;
    });
    await Bun.sleep(100);
    expect(done).toBe(false);
    await expect(fetch(new URL("/fast", url))).rejects.toThrow();
    release();
    const response = await inFlight;
    expect(await response.text()).toBe("done");
    await stopped;
    expect(done).toBe(true);
  });

  test("stops waiting at the deadline", async () => {
    const { url, release, drained, close } = serve("100 millis");
    const inFlight = fetch(new URL("/slow", url)).catch(() => null);
    await Bun.sleep(20);
    const started = performance.now();
    await drained();
    expect(performance.now() - started).toBeLessThan(1000);
    close();
    release();
    await inFlight;
  });
});
