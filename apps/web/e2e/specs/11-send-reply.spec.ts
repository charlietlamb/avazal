import { expect, test } from "@playwright/test";
import { openThread, outboxRows } from "../support";

const HISTORY = "eight years of tenant history";

test("a reply sent with ⌘↵ shows as Sending in the thread, then as the synced message", async ({
  page,
}) => {
  await openThread(page, "needs_reply", "Harbor PM call notes");
  await page.getByRole("textbox", { name: "Scope date" }).fill("Friday");
  await page.getByRole("textbox", { name: "History length" }).fill(HISTORY);
  await expect(page.getByText("1 gap to fill")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Enter");

  const message = page
    .locator("[data-message]")
    .filter({ hasText: HISTORY })
    .last();
  await expect(message.getByText("Sending", { exact: true })).toBeVisible();
  await expect(message.locator("time")).toBeVisible({ timeout: 30_000 });
  await expect(message.getByText("Sending", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(
    page
      .locator("[data-message]")
      .filter({ hasText: HISTORY })
      .last()
      .locator("time")
  ).toBeVisible();
  expect(
    (await outboxRows("Re: Harbor PM call notes")).map(
      ({ status, attempts, lastError }) => ({ status, attempts, lastError })
    )
  ).toEqual([{ status: "sent", attempts: 1, lastError: null }]);
});
