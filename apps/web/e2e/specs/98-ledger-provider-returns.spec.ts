import { expect, type Page, test } from "@playwright/test";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs a live Ledger stack (E2E_LEDGER_LIVE=1)"
);
test.setTimeout(120_000);

const LOADED = 60_000;

const started = (operation: string) => async (page: Page) => {
  const start = await page.evaluate(async (path) => {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    return { status: response.status, body: await response.json() };
  }, `/api/ledger/v1/${operation}`);
  expect(start.status).toBe(200);
  return String(start.body.url);
};

const providers = [
  {
    name: "Slack",
    fake: "E2E_SLACK_CONTROL_URL",
    open: started("slack/start"),
    returnPath: "/api/ledger/slack/callback",
    connected: /\/sources\?slack=connected&source=src_/,
  },
  {
    name: "GitHub",
    fake: "E2E_GITHUB_CONTROL_URL",
    open: started("github/start"),
    returnPath: "/api/ledger/github/setup",
    connected: /\/sources\/github\/\d+\?github=connected$/,
  },
  {
    name: "Linear",
    fake: "E2E_LINEAR_URL",
    open: () => Promise.resolve("/api/ledger/linear/connect"),
    returnPath: "/api/ledger/auth/oauth2/callback/linear-ledger",
    connected: /\/sources\?linear=connected&organization=/,
  },
];

for (const { name, fake, open, returnPath, connected } of providers) {
  test(`a signed-in admin returning from ${name} on another site lands connected through the www proxy`, async ({
    page,
  }) => {
    test.skip(!process.env[fake], `needs the ${name} fake (${fake})`);
    await page.goto("/sources");
    const url = await open(page);

    const providerReturn = page.waitForRequest((request) =>
      request.url().includes(returnPath)
    );
    await page.evaluate((target) => window.location.assign(target), url);
    const headers = await (await providerReturn).allHeaders();
    expect(headers["sec-fetch-site"]).toBe("cross-site");
    expect(headers["sec-fetch-mode"]).toBe("navigate");

    await expect(page).toHaveURL(connected, { timeout: LOADED });
  });
}
