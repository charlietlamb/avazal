import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { launchDesktop } from "../desktop";

test("six slow API requests cannot block a message read", async () => {
  let held = 0;
  const server = createServer((request, response) => {
    if (request.url?.startsWith("/v1/hold/")) {
      held++;
      return;
    }
    response.setHeader("content-type", "application/json");
    response.end(
      request.url === "/v1/messages-probe" ? '{"messages":["ready"]}' : "null"
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Missing concurrency probe port");
  }
  const previous = process.env.AVAZAL_API_URL;
  process.env.AVAZAL_API_URL = `http://127.0.0.1:${address.port}`;
  const desktop = await launchDesktop();
  try {
    await desktop.window.evaluate(() => {
      for (let index = 0; index < 6; index++) {
        fetch(`/v1/hold/${index}`).catch(() => undefined);
      }
    });
    await expect.poll(() => held).toBe(6);
    const result = await desktop.window.evaluate(async () => {
      try {
        const response = await fetch("/v1/messages-probe", {
          signal: AbortSignal.timeout(2000),
        });
        return await response.json();
      } catch {
        return { error: "message read blocked" };
      }
    });
    expect(result).toEqual({ messages: ["ready"] });
  } finally {
    await desktop.app.close();
    server.closeAllConnections();
    server.close();
    if (previous === undefined) {
      delete process.env.AVAZAL_API_URL;
    } else {
      process.env.AVAZAL_API_URL = previous;
    }
  }
});
