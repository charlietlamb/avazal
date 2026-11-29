import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, openChat, prepareChat } from "../chat";

const CHANNELS = ["general", "eng", "leadership", "billing-approvals"];
const SETTLE_MS = 800;
const COMPOSER = /^Message #/;
const API = /\/v1\/(?!links\/icon)/;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const visit = async (page: Page, name: string) => {
  await chatSidebar(page)
    .getByRole("link", { name: new RegExp(`^${name}( |$)`) })
    .first()
    .click();
  await expect(
    page.getByRole("textbox", { name: COMPOSER }).first()
  ).toBeVisible();
  await page.waitForTimeout(SETTLE_MS);
};

test("switching back to visited channels refetches nothing", async ({
  page,
}) => {
  await openChat(page);
  for (const name of CHANNELS) {
    await visit(page, name);
  }
  const fetched: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "GET" && API.test(request.url())) {
      fetched.push(new URL(request.url()).pathname);
    }
  });
  for (const name of CHANNELS) {
    await visit(page, name);
  }
  expect(
    fetched.filter((path) => path !== "/v1/agents/runs"),
    "warm switches should be served from the cache"
  ).toEqual([]);
  expect(
    fetched.filter((path) => path === "/v1/agents/runs").length
  ).toBeLessThanOrEqual(1);
});
