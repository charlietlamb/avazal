import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);

test("chat images keep the API's cache policy, so a reload reuses them", async () => {
  let hits = 0;
  const server = createServer((_request, response) => {
    hits += 1;
    response.writeHead(200, {
      "content-type": "image/png",
      "cache-control": "private, max-age=604800, immutable",
    });
    response.end(PIXEL);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Missing image probe port");
  }
  const desktop = await launchDesktop();
  try {
    await desktop.app.evaluate((_electron, url) => {
      const original = globalThis.fetch;
      Object.assign(globalThis, {
        fetch: (input: Parameters<typeof fetch>[0], init?: RequestInit) =>
          original(
            new URL(input.toString()).pathname.includes("/files/")
              ? url
              : input,
            init
          ),
      });
    }, `http://127.0.0.1:${address.port}/pixel`);
    const show = () =>
      desktop.window.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            const image = document.createElement("img");
            image.onload = () => {
              image.remove();
              resolve(true);
            };
            image.onerror = () => resolve(false);
            image.src =
              "/v1/chat/workspaces/chws_probe/files/F0PROBE?variant=thumb";
            document.body.append(image);
          })
      );
    expect(await show()).toBe(true);
    await desktop.window.reload();
    expect(await show()).toBe(true);
    expect(hits).toBe(1);
  } finally {
    await desktop.app.close();
    server.closeAllConnections();
    server.close();
  }
});

test("chat images survive a relaunch from the desktop media cache", async () => {
  let hits = 0;
  const server = createServer((_request, response) => {
    hits += 1;
    response.writeHead(200, {
      "content-type": "image/png",
      "cache-control": "private, max-age=604800, immutable",
    });
    response.end(PIXEL);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Missing image probe port");
  }
  const userData = mkdtempSync(join(tmpdir(), "avazal-media-cache-"));
  const showAfterLaunch = async () => {
    const desktop = await launchDesktop(userData);
    try {
      await desktop.app.evaluate((_electron, url) => {
        const original = globalThis.fetch;
        Object.assign(globalThis, {
          fetch: (input: Parameters<typeof fetch>[0], init?: RequestInit) =>
            original(
              new URL(input.toString()).pathname.includes("/files/")
                ? url
                : input,
              init
            ),
        });
      }, `http://127.0.0.1:${address.port}/pixel`);
      const shown = await desktop.window.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            const image = document.createElement("img");
            image.onload = () => resolve(true);
            image.onerror = () => resolve(false);
            image.src =
              "/v1/chat/workspaces/chws_probe/files/F0RELAUNCH?variant=thumb";
            document.body.append(image);
          })
      );
      await new Promise((done) => setTimeout(done, 500));
      return shown;
    } finally {
      await desktop.app.close();
    }
  };
  try {
    expect(await showAfterLaunch()).toBe(true);
    expect(await showAfterLaunch()).toBe(true);
    expect(hits).toBe(1);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
