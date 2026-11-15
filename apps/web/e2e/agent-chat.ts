import {
  type Browser,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";
import { CHAT_STATE, composer, prepareChat, sidebarLink } from "./chat";
import {
  disconnectSlack,
  linkSlack,
  SYNC_TIMEOUT_MS,
  slackWorkspaceId,
} from "./slack";

const OPEN_ATTEMPT_MS = 10_000;
const FAKE_AGENT_KEY = "fake_e2e_key_1234";

export const runCard = (row: Locator) => row.locator("[data-run-card]");

export const openRun = (card: Locator) =>
  card.getByRole("link", { name: "Open run" });

const postJson = (page: Page, path: string, method: string, body: unknown) =>
  page.evaluate(
    async ({ path, method, body }) =>
      (
        await fetch(path, {
          method,
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      ).status,
    { path, method, body }
  );

export const prepareAgentChat = async (browser: Browser) => {
  await disconnectSlack(browser);
  await prepareChat(browser);
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  const workspaceId = await slackWorkspaceId(page);
  expect(
    await postJson(page, `/v1/chat/workspaces/${workspaceId}/import`, "PUT", {
      mode: "all",
    })
  ).toBe(204);
  expect(
    await postJson(page, "/v1/agents/credentials", "POST", {
      key: FAKE_AGENT_KEY,
      shared: false,
    })
  ).toBe(201);
  await context.close();
  return workspaceId;
};

export const openGeneral = async (page: Page, workspaceId: string) => {
  await expect(async () => {
    await page.goto(`/chat?workspace=${workspaceId}`);
    await expect(sidebarLink(page, "general")).toBeVisible({
      timeout: OPEN_ATTEMPT_MS,
    });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await sidebarLink(page, "general").click();
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
  return composer(page, "Message #general");
};
