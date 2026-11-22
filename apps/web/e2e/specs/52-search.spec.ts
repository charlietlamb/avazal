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
  await expect(page.getByRole("textbox", { name: "Search" })).toBeFocused();
  await shoot(page, "start");
  await input.fill("Shopify from:@sarah in:#customers after:2020-01-01");
  await input.press("Enter");
  await expect(input).toHaveValue("Shopify");
  await expect(page).toHaveURL(FILTERED_URL);
  const filters = page.getByRole("main");
  await expect(filters.getByText("From Sarah Kim")).toBeVisible();
  await expect(filters.getByText("In customers")).toBeVisible();
  await expect(filters.getByText("Since 2 Jan 2020")).toBeVisible();
  await expect(filters).toContainText("Shopify renewed for two more years.");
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
  await input.fill("Shopify renewed");
  await input.press("Enter");
  const result = page.getByRole("link", { name: "Sarah Kim: Shopify renewed" });
  await expect(result).toHaveCount(1);
  await result.click();
  await expect(page).toHaveURL(ANCHORED_URL);
  await expect(
    message(page, "Shopify renewed for two more years.")
  ).toBeVisible();

  const again = await openSearch(page);
  await again.fill("");
  await again.press("Enter");
  const recent = page.getByRole("list", { name: "Recent searches" });
  await expect(
    recent.getByRole("button", { name: "Search for Shopify renewed" })
  ).toBeVisible();
  await shoot(page, "recent");
  await recent.getByRole("button", { name: "Forget Shopify renewed" }).click();
  await expect(recent).toBeHidden();
});

test("arrow keys move through results and Enter opens one", async ({
  page,
}) => {
  const input = await openSearch(page);
  await input.fill("Shopify renewed");
  await input.press("Enter");
  const result = page.getByRole("link", { name: "Sarah Kim: Shopify renewed" });
  await expect(result).toHaveCount(1);
  await input.press("ArrowDown");
  await expect(page.locator("[data-list-row][data-cursor]")).toHaveCount(1);
  await expect(input).toBeFocused();
  await shoot(page, "cursor");
  await input.press("Enter");
  await expect(page).toHaveURL(ANCHORED_URL);
});

const firstRowLayout = (page: Page) =>
  page
    .locator("[data-list-row]")
    .first()
    .evaluate((row) => {
      const box = (element: Element) => {
        const rect = element.getBoundingClientRect();
        return [rect.left, rect.top, rect.height].map(Math.round);
      };
      const heading = row.closest(
        "[aria-label='Search results']"
      )?.previousElementSibling;
      return {
        heading: heading ? box(heading) : null,
        row: box(row),
        lanes: [...row.children].map((lane) => box(lane)[0]),
      };
    });

test("the loading skeleton has the loaded rows' layout", async ({ page }) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/v1/chat/search?*", async (route) => {
    await held;
    await route.continue();
  });
  const input = await openSearch(page);
  await input.fill("Shopify renewed");
  await input.press("Enter");
  const skeleton = page.locator("[data-skeleton]");
  await expect(skeleton).toHaveCount(1);
  await expect(page.getByText("4 results")).toHaveCount(1);
  const loading = await firstRowLayout(page);
  await shoot(page, "loading");
  release();
  await expect(skeleton).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Sarah Kim: Shopify renewed" })
  ).toHaveCount(1);
  await shoot(page, "loaded");
  expect(await firstRowLayout(page)).toEqual(loading);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("reaching the end of the results loads the next page", async ({
  page,
}) => {
  const limits: string[] = [];
  await page.route("**/v1/chat/search?*", async (route) => {
    const limit = new URL(route.request().url()).searchParams.get("limit");
    limits.push(limit ?? "");
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, more: limit !== "60" } });
  });
  const input = await openSearch(page);
  await input.fill("in:#design");
  await input.press("Enter");
  await expect(input).toHaveValue("");
  await expect.poll(() => limits).toContain("60");
  await shoot(page, "more");
  expect(limits).toContain("40");
  expect(limits).not.toContain("80");
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
