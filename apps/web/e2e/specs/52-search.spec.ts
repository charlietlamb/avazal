import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  message,
  openChat,
  prepareChat,
} from "../chat";

const SHOTS = process.env.SEARCH_SHOTS;
const FILTERED_URL = /from=.*in=chcv_.*date=\d{4}-\d{2}-\d{2}\.\./;
const FROM_URL = /from=/;
const ANCHORED_URL = /conversation=chcv_.*message=/;

test.use({
  storageState: CHAT_STATE,
  colorScheme: (process.env.SEARCH_SCHEME as "dark" | "light") ?? "dark",
  viewport: { width: 1440, height: 900 },
});

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const shoot = async (page: Page, name: string) => {
  if (SHOTS) {
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
};

const openSearch = async (page: Page) => {
  await openChat(page);
  await chatSidebar(page).getByRole("button", { name: "Search" }).click();
  return page.getByRole("textbox", { name: "Search" });
};

test("typed operators become filter chips that survive a reload", async ({
  page,
}) => {
  const input = await openSearch(page);
  await expect(page.getByRole("region", { name: "Search tips" })).toBeVisible();
  await shoot(page, "start");
  await input.fill("Harbor from:@sarah in:#customers after:2020-01-01");
  await input.press("Enter");
  await expect(input).toHaveValue("Harbor");
  await expect(page).toHaveURL(FILTERED_URL);
  const filters = page.getByRole("main");
  await expect(filters.getByText("From Sarah Kim")).toBeVisible();
  await expect(filters.getByText("In customers")).toBeVisible();
  await expect(filters.getByText("Since 2 Jan 2020")).toBeVisible();
  await expect(filters).toContainText("Harbor renewed for two more years.");
  await shoot(page, "filtered");

  await page.reload();
  await expect(
    page.getByRole("main").getByText("From Sarah Kim")
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear From" }).click();
  await expect(page).not.toHaveURL(FROM_URL);
});

test("a result opens at the message, and the search is remembered", async ({
  page,
}) => {
  const input = await openSearch(page);
  await input.fill("Harbor renewed");
  await input.press("Enter");
  const result = page.getByRole("link", { name: "Sarah Kim: Harbor renewed" });
  await expect(result).toHaveCount(1);
  await result.click();
  await expect(page).toHaveURL(ANCHORED_URL);
  await expect(
    message(page, "Harbor renewed for two more years.")
  ).toBeVisible();

  const again = await openSearch(page);
  await again.fill("");
  await again.press("Enter");
  const recent = page.getByRole("list", { name: "Recent searches" });
  await expect(
    recent.getByRole("button", { name: "Search for Harbor renewed" })
  ).toBeVisible();
  await shoot(page, "recent");
  await recent.getByRole("button", { name: "Forget Harbor renewed" }).click();
  await expect(recent).toBeHidden();
});

test("arrow keys move through results and Enter opens one", async ({
  page,
}) => {
  const input = await openSearch(page);
  await input.fill("Harbor renewed");
  await input.press("Enter");
  const result = page.getByRole("link", { name: "Sarah Kim: Harbor renewed" });
  await expect(result).toHaveCount(1);
  await input.press("ArrowDown");
  await expect(page.locator("[data-list-row][data-cursor]")).toHaveCount(1);
  await expect(input).toBeFocused();
  await shoot(page, "cursor");
  await input.press("Enter");
  await expect(page).toHaveURL(ANCHORED_URL);
});

test("Show more asks for the next page of results", async ({ page }) => {
  const limits: string[] = [];
  await page.route("**/v1/chat/search?*", async (route) => {
    const limit = new URL(route.request().url()).searchParams.get("limit");
    limits.push(limit ?? "");
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, more: limit === "20" } });
  });
  const input = await openSearch(page);
  await input.fill("in:#design");
  await input.press("Enter");
  await expect(input).toHaveValue("");
  const more = page.getByRole("button", { name: "Show more" });
  await expect(more).toBeVisible();
  await shoot(page, "more");
  await more.click();
  await expect(more).toBeHidden();
  expect(limits).toContain("40");
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
