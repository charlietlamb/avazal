import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { launchDesktop } from "../desktop";

test("authenticated API reads bypass Chromium's HTTP cache", async () => {
  let version = 0;
  const server = createServer((_request, response) => {
    response.writeHead(200, {
      "content-type": "application/json",
      "cache-control": "max-age=3600",
    });
    response.end(JSON.stringify({ version: ++version }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Missing cache probe port");
  }
  const desktop = await launchDesktop();
  try {
    await desktop.app.evaluate((_electron, url) => {
      const original = globalThis.fetch;
      Object.assign(globalThis, {
        fetch: (input: Parameters<typeof fetch>[0], init?: RequestInit) =>
          original(
            new URL(input.toString()).pathname === "/v1/cache-probe"
              ? url
              : input,
            init
          ),
      });
    }, `http://127.0.0.1:${address.port}/probe`);
    const read = () =>
      desktop.window.evaluate(async () => {
        const response = await fetch("/v1/cache-probe");
        return {
          body: await response.json(),
          cache: response.headers.get("cache-control"),
        };
      });
    expect((await read()).body.version).toBe(1);
    const second = await read();
    expect(second.body.version).toBe(2);
    expect(second.cache).toBe("no-store");
  } finally {
    await desktop.app.close();
    server.closeAllConnections();
    server.close();
  }
});
