import { expect, test } from "@playwright/test";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger" ||
    !process.env.E2E_SLACK_CONTROL_URL,
  "needs a live Ledger stack with the Slack fake (E2E_LEDGER_LIVE=1 E2E_SLACK_PORT)"
);
test.setTimeout(120_000);

const LOADED = 60_000;
const CONNECTED = /\/sources\?slack=connected&source=src_/;

test("a signed-in admin returning from Slack on another site lands connected through the www proxy", async ({
  page,
}) => {
  await page.goto("/sources");
  const start = await page.evaluate(async () => {
    const response = await fetch("/api/ledger/v1/slack/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    return { status: response.status, body: await response.json() };
  });
  expect(start.status).toBe(200);
  const authorize = new URL(start.body.url);
  expect(authorize.hostname).not.toBe(new URL(page.url()).hostname);

  const callback = page.waitForRequest((request) =>
    request.url().includes("/api/ledger/slack/callback")
  );
  await page.evaluate((url) => window.location.assign(url), authorize.href);
  const headers = await (await callback).allHeaders();
  expect(headers["sec-fetch-site"]).toBe("cross-site");
  expect(headers["sec-fetch-mode"]).toBe("navigate");

  await expect(page).toHaveURL(CONNECTED, { timeout: LOADED });
});
