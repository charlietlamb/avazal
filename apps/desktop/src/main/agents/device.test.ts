import { expect, spyOn, test } from "bun:test";
import { devicePath } from "@avazal/schema/agents/devices/devices-api";
import { AgentDeviceId } from "@avazal/schema/agents/runs/ids";
import type { FeedOptions } from "@avazal/schema/http/sse-feed";
import { Duration, Effect, Stream } from "effect";
import { startDevice } from "./device";

const deviceFiles = (): Promise<{
  readFile: (file: string, encoding: "utf8") => Promise<string>;
}> => import("node:fs/promises");
const network: { fetch: (url: URL, init?: RequestInit) => Promise<Response> } =
  globalThis;

const id = AgentDeviceId.make("adev_test");
const apiUrl = "https://device.test";
const commandsUrl = new URL(`${devicePath(id)}/commands`, apiUrl);

const start = () =>
  startDevice({
    apiUrl,
    idFile: "device-id",
    jar: Promise.resolve({
      clear: () => undefined,
      flushed: () => Promise.resolve(),
      header: () => "",
      merge: () => undefined,
      onChange: () => () => undefined,
      writing: () => false,
    }),
    name: "Test device",
    roots: [],
    run: () => Promise.resolve({ code: 1, stderr: "", stdout: "" }),
    statusEvery: Duration.seconds(30),
  });

const waitFor = <A>(promise: Promise<A>) =>
  Effect.runPromise(
    Effect.promise(() => promise).pipe(Effect.timeout("1 second"))
  );

test("reconnects after the first connection aborts while loading the device ID", async () => {
  const loading = Promise.withResolvers<void>();
  const saved = Promise.withResolvers<string>();
  const connection = Promise.withResolvers<FeedOptions["connect"]>();
  const read = spyOn(await deviceFiles(), "readFile").mockImplementationOnce(
    () => {
      loading.resolve();
      return saved.promise;
    }
  );
  const sse = spyOn(
    await import("@avazal/schema/http/sse-feed"),
    "sseFeed"
  ).mockImplementationOnce(({ connect }) => {
    connection.resolve(connect);
    return Stream.empty;
  });
  const request = spyOn(network, "fetch").mockResolvedValue(
    new Response(null, { status: 204 })
  );
  const device = start();
  try {
    const connect = await waitFor(connection.promise);
    const first = new AbortController();
    const completed = connect(null, first.signal).then(
      () => true,
      () => false
    );
    await waitFor(loading.promise);
    first.abort();
    expect(await waitFor(completed)).toBe(false);
    expect(request).not.toHaveBeenCalled();

    saved.resolve(id);
    const next = await waitFor(connect(null, new AbortController().signal));
    expect(next.status).toBe(204);
    expect(
      request.mock.calls.map(([url, init]) => [String(url), init?.method])
    ).toEqual([
      [new URL(devicePath(id), apiUrl).href, "PUT"],
      [commandsUrl.href, undefined],
    ]);
    expect(read).toHaveBeenCalledTimes(1);
  } finally {
    saved.resolve(id);
    device.stop();
    request.mockRestore();
    sse.mockRestore();
    read.mockRestore();
  }
});

test("aborts a rejected command response after receiving its headers", async () => {
  const aborted = Promise.withResolvers<void>();
  const read = spyOn(await deviceFiles(), "readFile").mockResolvedValueOnce(id);
  const request = spyOn(network, "fetch").mockImplementation((url, init) => {
    if (String(url) !== commandsUrl.href) {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    init?.signal?.addEventListener("abort", () => aborted.resolve(), {
      once: true,
    });
    return Promise.resolve(
      new Response(new ReadableStream<Uint8Array>(), { status: 503 })
    );
  });
  const device = start();
  try {
    await waitFor(aborted.promise);
  } finally {
    device.stop();
    request.mockRestore();
    read.mockRestore();
  }
});
