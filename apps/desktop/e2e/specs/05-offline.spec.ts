import { expect, test } from "@playwright/test";
import { launchDesktop } from "../desktop";

test("launches without the server and shows the app shell", async () => {
  const previous = process.env.AUTH_SERVER_URL;
  process.env.AUTH_SERVER_URL = "http://127.0.0.1:9";
  const desktop = await launchDesktop();
  process.env.AUTH_SERVER_URL = previous;
  const response = await desktop.window.evaluate(async () => {
    const result = await fetch("/v1/mail/threads");
    return { status: result.status, body: await result.json() };
  });
  expect(response.status).toBe(502);
  expect(response.body).toMatchObject({ _tag: "ServerUnreachable" });
  await expect(desktop.window.locator("body")).not.toBeEmpty();
  await desktop.app.close();
});
