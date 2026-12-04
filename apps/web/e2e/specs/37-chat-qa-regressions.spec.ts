import { expect, test } from "@playwright/test";
import { CHAT_STATE, openChat, prepareChat } from "../chat";

const NEW_MESSAGES = /new messages?/;
const PRIYA = /Priya/;
const RETRY = /try again|retry/i;
const DESIGN = /^design\b/;

test.use({ storageState: CHAT_STATE });
test.beforeEach(async ({ browser }) => prepareChat(browser));
const people = (url: URL) =>
  url.pathname.startsWith("/v1/chat/workspaces/") &&
  url.pathname.endsWith("/members");
test("recipient picker distinguishes loading from no matches", async ({
  page,
}) => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route(people, async (route) => {
    requests++;
    await gate;
    await route.continue().catch(() => undefined);
  });
  try {
    await page.goto("/w/chat");
    await page.locator("[data-design=nav-compose]").click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("textbox", { name: "To", exact: true })
      .fill("Priya");
    await expect.poll(() => requests).toBeGreaterThan(0);
    await dialog.evaluate(async (e) => {
      await Promise.all(
        e
          .getAnimations({ subtree: true })
          .map((a) => a.finished.catch(() => undefined))
      );
    });
    await expect(dialog.getByRole("status")).toHaveText("Loading people…");
    await page.screenshot({ path: test.info().outputPath("pending.png") });
    await expect(dialog.getByText("No people or groups match")).toHaveCount(0, {
      timeout: 500,
    });
    release();
    await expect(dialog.getByRole("option", { name: PRIYA })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("loaded.png") });
  } finally {
    release();
  }
});
test("recipient picker offers recovery after directory failure", async ({
  page,
}) => {
  let requests = 0;
  await page.route(people, (route) => {
    requests++;
    return route.abort("failed");
  });
  await page.goto("/w/chat");
  await page.locator("[data-design=nav-compose]").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "To", exact: true }).fill("Priya");
  await expect
    .poll(() => requests, { timeout: 20_000 })
    .toBeGreaterThanOrEqual(3);
  await expect(dialog.getByText("No people or groups match")).toHaveCount(0, {
    timeout: 500,
  });
  await expect(dialog.getByRole("button", { name: RETRY })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("failed.png") });
  await page.unroute(people);
  await dialog.getByRole("button", { name: RETRY }).click();
  await expect(dialog.getByRole("option", { name: PRIYA })).toBeVisible();
});
test("long draft keeps mention results inside the window", async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 600 });
  await openChat(page);
  await page
    .locator("[data-design=chat-sidebar]")
    .getByRole("link", { name: DESIGN })
    .click();
  const input = page.getByRole("textbox", {
    name: "Message #design",
    exact: true,
  });
  await expect(input).toBeVisible();
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
  const value =
    "Please review this long draft before we send the updated launch plan.\n".repeat(
      20
    );
  await input.fill(value);
  await expect(input).toContainText("Please review");
  await input.press("End");
  await input.pressSequentially(" @a");
  const list = page.getByRole("listbox");
  await expect(list).toBeVisible();
  await expect(list.getByRole("option").first()).toBeAttached();
  await page.screenshot({ path: test.info().outputPath("mention-menu.png") });
  const bounds = await list.boundingBox();
  expect(bounds?.y).toBeGreaterThanOrEqual(0);
  expect(
    await list.evaluate((e) => e.getBoundingClientRect().bottom)
  ).toBeLessThanOrEqual(600);
  await expect(input).toBeFocused();
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(list).toHaveCount(0);
  await expect(input).toBeFocused();
  await expect(input).toContainText("Please review");
});

test("unread actions stay separate from message actions with a profile open", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.route("**/v1/realtime/read", (route) => route.abort());
  await page.goto("/w/chat?tab=all");
  await page
    .locator("[data-design=chat-sidebar]")
    .getByRole("link", { name: DESIGN })
    .click();
  const input = page.getByRole("textbox", {
    name: "Message #design",
    exact: true,
  });
  await input.fill(
    "Long draft text that wraps across the composer. ".repeat(50)
  );
  await input.fill("");
  await page
    .getByRole("link", { name: "Open Priya Raman's profile", exact: true })
    .first()
    .click();
  await expect(page.getByLabel("Close profile", { exact: true })).toBeVisible();
  const unread = page.getByRole("button", { name: NEW_MESSAGES });
  await expect(unread).toBeVisible();
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("link", {
        name: "Open Priya Raman's profile",
        exact: true,
      }),
    })
    .first()
    .hover();
  const bar = page.locator("[data-hover-bar]").first();
  await expect(bar).toBeVisible();
  const covered = await unread.locator("..").evaluate((pill) => {
    const rect = pill.getBoundingClientRect();
    const middle = rect.top + rect.height / 2;
    const points = [
      [rect.left + rect.height / 2, middle],
      [rect.left + rect.width / 2, middle],
      [rect.right - rect.height / 2, middle],
      [rect.left + rect.width / 2, rect.top + 2],
      [rect.left + rect.width / 2, rect.bottom - 2],
    ] as const;
    return points.filter(([x, y]) => {
      const hit = pill.ownerDocument.elementFromPoint(x, y);
      return hit === null || !pill.contains(hit);
    }).length;
  });
  expect(covered, "points of the unread pill covered by other UI").toBe(0);
  await page.screenshot({ path: test.info().outputPath("unread-profile.png") });
  await unread.click();
  await expect(unread).toBeHidden();
  await expect(page.locator("[data-new-line]")).toBeInViewport();
});
