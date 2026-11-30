import { describe, expect, test } from "bun:test";
import { HttpServerResponse } from "@effect/platform";
import { type Duration, Effect, Stream } from "effect";
import { makeDrain, Shutdown } from "../../src/http/drain";
import { sseResponse } from "../../src/http/hint-stream";

const serve = (deadline: Duration.DurationInput) => {
  const { promise: released, resolve: release } = Promise.withResolvers<void>();
  const { track, drain } = Effect.runSync(makeDrain(deadline));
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

const stopped = { stop: () => Promise.resolve() };

describe("drain", () => {
  test("refuses new connections and finishes in-flight requests", async () => {
    const { url, release, drained } = serve("5 seconds");
    const inFlight = fetch(new URL("/slow", url));
    await Bun.sleep(20);
    let done = false;
    const stopping = drained().then(() => {
      done = true;
    });
    await Bun.sleep(100);
    expect(done).toBe(false);
    await expect(fetch(new URL("/fast", url))).rejects.toThrow();
    release();
    const response = await inFlight;
    expect(await response.text()).toBe("done");
    await stopping;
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

  test("health reports not ready while draining, other requests are still served", async () => {
    const { track, drain } = Effect.runSync(makeDrain("1 second"));
    const fetch = track(() => Promise.resolve(new Response("ok")));
    const health = new Request("http://localhost/healthz");
    expect((await fetch(health)).status).toBe(200);
    await Effect.runPromise(drain(stopped));
    expect((await fetch(health)).status).toBe(503);
    expect(
      (await fetch(new Request("http://localhost/v1/chat/sidebar"))).status
    ).toBe(200);
  });

  test("ends open event streams so clients reconnect elsewhere", async () => {
    const { drain, shutdown } = Effect.runSync(makeDrain("1 second"));
    const response = HttpServerResponse.toWeb(
      Effect.runSync(
        sseResponse(
          Stream.concat(Stream.make(": connected\n\n"), Stream.never),
          Effect.succeed("valid")
        ).pipe(Effect.provideService(Shutdown, shutdown))
      )
    );
    const body = response.text();
    await Effect.runPromise(drain(stopped));
    expect(await body).toBe(": connected\n\n");
  });
});
