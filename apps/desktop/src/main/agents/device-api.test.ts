import { expect, test } from "bun:test";
import { Effect, Either } from "effect";
import { makeDeviceApi } from "./device-api";

test("device writes preserve the API contract and report rejection as a typed failure", async () => {
  const requests: unknown[] = [];
  const cookies: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request) => {
      requests.push({
        path: new URL(request.url).pathname,
        method: request.method,
        cookie: request.headers.get("cookie"),
        body: await request.json(),
      });
      return new Response(null, {
        status: 503,
        headers: { "set-cookie": "session=refreshed" },
      });
    },
  });
  try {
    const api = makeDeviceApi(
      server.url.href,
      Promise.resolve({
        header: () => "session=original",
        merge: (headers) => {
          cookies.push(...headers);
        },
      })
    );
    const result = await Effect.runPromise(
      api.write("/device", "PUT", { name: "Test Mac" }).pipe(Effect.either)
    );
    expect(Either.isLeft(result) && result.left).toMatchObject({
      _tag: "DeviceRequestRejected",
      path: "/device",
      status: 503,
    });
    expect(requests).toEqual([
      {
        path: "/device",
        method: "PUT",
        cookie: "session=original",
        body: { name: "Test Mac" },
      },
    ]);
    expect(cookies).toEqual(["session=refreshed"]);
  } finally {
    server.stop(true);
  }
});
