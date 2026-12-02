import { type Browser, expect, type Page, test } from "@playwright/test";
import { AUTH_STATE } from "../auth-state";
import { expectHydrated } from "../hydration";
import { MCP_CLIENT_NAME, MCP_REDIRECT, mcpOAuthClient } from "../mcp-oauth";
import { linkSlackSignIn, SLACK_CONTROL } from "../slack";

const THEMES = ["light", "dark"] as const;
const SHOTS = process.env.MCP_OAUTH_SHOTS;

test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);
test.skip(!SLACK_CONTROL, "needs the Slack fake (E2E_SLACK_PORT)");

const shoot = async (page: Page, name: string) => {
  for (const theme of THEMES) {
    await page.emulateMedia({ colorScheme: theme });
    await page.screenshot({
      path: SHOTS
        ? `${SHOTS}/${name}-${theme}.png`
        : test.info().outputPath(`${name}-${theme}.png`),
    });
  }
};

const prepareSlackSignIn = async (browser: Browser, baseURL?: string) => {
  const setup = await browser.newPage({ baseURL, storageState: AUTH_STATE });
  try {
    await linkSlackSignIn(setup);
  } finally {
    await setup.close();
  }
};

test("an MCP client signs in through the browser and calls tools with the approved access", async ({
  browser,
  page,
  baseURL,
}) => {
  await prepareSlackSignIn(browser, baseURL);
  const mcp = mcpOAuthClient(`${baseURL}/mcp`);
  const authorize = await mcp.start();
  expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");
  expect(authorize.searchParams.get("resource")).toBe(`${baseURL}/mcp`);

  await page.goto(authorize.href);
  await expect(
    page.getByRole("heading", { name: `Sign in to connect ${MCP_CLIENT_NAME}` })
  ).toBeVisible({ timeout: 30_000 });
  const slack = page.getByRole("button", { name: "Slack" });
  await expect(slack).toBeVisible();
  await expect(page.getByRole("button", { name: "Google" })).toBeVisible();
  await shoot(page, "mcp-oauth-sign-in");

  await expectHydrated(slack);
  await slack.click();
  const consent = page.getByRole("heading", {
    name: `${MCP_CLIENT_NAME} wants to access Avazal`,
  });
  await expect(consent).toBeVisible();
  const access = page.getByRole("group", { name: "Access" });
  await expect(
    access
      .getByRole("group", { name: "Messages access" })
      .getByRole("button", { name: "Read", pressed: true })
  ).toBeVisible();
  await expect(
    access.getByRole("button", { name: "Send", pressed: true })
  ).toHaveCount(0);
  await shoot(page, "mcp-oauth-consent");

  await page.route(`${MCP_REDIRECT}**`, (route) =>
    route.fulfill({
      body: "You can close this tab.",
      contentType: "text/plain",
    })
  );
  await page.getByRole("button", { name: "Allow access" }).click();
  await page.waitForURL((url) => url.href.startsWith(MCP_REDIRECT));
  const code = new URL(page.url()).searchParams.get("code");
  expect(code).toBeTruthy();

  const client = await mcp.finish(code ?? "");
  expect(mcp.tokens()?.access_token.startsWith("avz_at_")).toBe(true);
  expect(mcp.tokens()?.refresh_token?.startsWith("avz_rt_")).toBe(true);
  const names = (await client.listTools()).tools.map((tool) => tool.name);
  expect(names).toEqual(expect.arrayContaining(["search", "whoami"]));
  expect(names).not.toContain("send");
  const whoami = await client.callTool({ name: "whoami", arguments: {} });
  expect(whoami.isError).toBeFalsy();
  expect(JSON.stringify(whoami.content)).toContain(MCP_CLIENT_NAME);
  const search = await client.callTool({
    name: "search",
    arguments: { query: "invoice" },
  });
  expect(search.isError).toBeFalsy();

  await page.goto("/settings/api-keys");
  const row = page.getByRole("listitem").filter({ hasText: MCP_CLIENT_NAME });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Read only");
  await shoot(page, "mcp-oauth-connected-apps");

  await row.getByRole("button", { name: "Disconnect" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Disconnect" })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("No connected apps")).toBeVisible();
  const revoked = await page.request.post("/mcp", {
    headers: {
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${mcp.tokens()?.access_token}`,
    },
    data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
  });
  expect(revoked.status()).toBe(401);
  await client.close();
});
