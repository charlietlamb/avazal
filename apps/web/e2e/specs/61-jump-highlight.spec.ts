import { expect, type Page, test } from "@playwright/test";
import { FULL_MOTION } from "../motion";

const MEDIA = "/dev/chat?state=types&conversation=chcv_c0types";
const LINKED = "[data-linked-message]";

test.use(FULL_MOTION);

const scrollStream = (page: Page, to: "top" | "bottom") =>
  page
    .locator("[data-message]")
    .first()
    .evaluate((row, edge) => {
      let node = row.parentElement;
      while (node !== null && getComputedStyle(node).overflowY !== "auto") {
        node = node.parentElement;
      }
      node?.scrollTo({ top: edge === "top" ? 0 : node.scrollHeight });
    }, to);

const highlightAnimating = (page: Page) =>
  page
    .locator(LINKED)
    .evaluate(
      (row) =>
        row
          .getAnimations()
          .filter((animation) => animation.playState === "running").length
    );

test("the jump highlight fades once and does not replay when the row scrolls back into view", async ({
  page,
}) => {
  await page.goto(MEDIA);
  const last = page.locator("[data-message]").last();
  await expect(last).toBeVisible({ timeout: 60_000 });
  const id = await last.getAttribute("data-message");
  await page.goto(`${MEDIA}&message=${id}`);
  const linked = page.locator(LINKED);
  await expect(linked.locator(`[data-message="${id}"]`)).toBeVisible({
    timeout: 60_000,
  });
  await expect.poll(() => highlightAnimating(page)).toBe(0);
  await scrollStream(page, "top");
  await expect(linked).toHaveCount(0);
  await scrollStream(page, "bottom");
  await expect(linked).toHaveCount(1);
  expect(await highlightAnimating(page)).toBe(0);
});
