import { expect } from "@playwright/test";
import { test } from "../design-test";

const CLOSE = /Close/;
const REPLIES = /3 replies/;

for (const theme of ["light", "dark"] as const) {
  test(`side pane resizes without losing the conversation · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(
      "/dev/chat?state=paper&conversation=chcv_c0design&profile=U0PRIYA"
    );
    const pane = page.getByRole("complementary", { name: "Profile" });
    const handle = page.getByRole("separator", { name: "Resize side pane" });
    await expect(handle).toBeVisible();
    await expect
      .poll(() => handle.getAttribute("aria-valuenow"), { timeout: 30_000 })
      .not.toBeNull();
    const editor = page.locator('[contenteditable="true"]').first();
    await editor.fill("Keep this draft");
    const width = () => pane.evaluate((e) => e.getBoundingClientRect().width);
    await expect.poll(width).toBeCloseTo(380, 0);
    const edge = await handle.boundingBox();
    if (!edge) {
      throw new Error("Missing resize divider");
    }
    await page.mouse.move(edge.x + edge.width / 2, edge.y + 100);
    await page.mouse.down();
    await page.mouse.move(edge.x - 150, edge.y + 100, { steps: 15 });
    await page.mouse.up();
    await expect.poll(width).toBeGreaterThan(500);
    await expect(editor).toHaveText("Keep this draft");
    await handle.focus();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(width).toBeGreaterThan(530);
    await page.keyboard.press("Home");
    await expect.poll(width).toBeCloseTo(640, 0);
    await page.keyboard.press("End");
    await expect.poll(width).toBeCloseTo(300, 0);
    await page.screenshot({ path: info.outputPath(`resized-${theme}.png`) });
    await page.setViewportSize({ width: 900, height: 800 });
    await expect(handle).toBeHidden();
    await expect(editor).toBeHidden();
    await expect.poll(width).toBeGreaterThan(550);
    await pane.getByRole("button", { name: CLOSE }).click();
    await expect(editor).toBeVisible();
    await expect(editor).toHaveText("Keep this draft");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("link", { name: REPLIES }).first().click();
    await expect(
      page.getByRole("complementary", { name: "Thread" })
    ).toBeVisible();
    await expect(handle).toBeVisible();
    await expect(editor).toHaveText("Keep this draft");
  });
}
