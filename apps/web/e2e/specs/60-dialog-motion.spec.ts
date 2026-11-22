import { expect, type Locator, type Page, test } from "@playwright/test";

const SLOW = 0.1;
const DESIGN = "/dev/chat?state=design&conversation=chcv_c0design";
const MID_EXIT_MS = 750;
const POPUP = "[data-slot=dialog-content]";

const slowDown = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: SLOW });
};

const running = (popup: Locator) =>
  popup.evaluate((element) =>
    element
      .getAnimations()
      .filter((animation) => animation.playState === "running")
      .map((animation) =>
        animation instanceof CSSTransition ? animation.transitionProperty : ""
      )
  );

const frame = async (page: Page, name: string) => {
  const path = test.info().outputPath(`${name}.png`);
  await page.screenshot({ path });
  await test.info().attach(name, { contentType: "image/png", path });
};

test("a store-driven dialog plays its entrance and stays mounted through its exit", async ({
  page,
}) => {
  await page.goto(DESIGN);
  await expect(page.getByRole("button", { name: "New message" })).toBeVisible();
  await slowDown(page);
  await page.getByRole("button", { name: "New message" }).click();
  const popup = page.locator(POPUP);
  await expect(popup).toBeAttached();
  expect(await running(popup)).toContain("opacity");
  await frame(page, "open-start");
  await expect(popup).toHaveCSS("opacity", "1", { timeout: 10_000 });
  await frame(page, "open-end");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(MID_EXIT_MS);
  await expect(popup).toBeAttached();
  await expect(popup).toHaveAttribute("data-ending-style", "");
  expect(await running(popup)).toContain("opacity");
  await frame(page, "close-mid");
  await expect(popup).not.toBeAttached({ timeout: 10_000 });
  await frame(page, "close-end");
});

test("a nested dialog dims its parent and the parent returns when it closes", async ({
  page,
}) => {
  await page.goto(`${DESIGN}&dialog=edit-profile`);
  const parent = page.locator(POPUP).first();
  await expect(parent).toHaveCSS("opacity", "1");
  await slowDown(page);
  await page.getByRole("button", { name: "Change photo" }).click();
  await expect(parent).toHaveAttribute("data-nested-dialog-open", "");
  expect(await running(parent)).toContain("filter");
  await frame(page, "nested-open-start");
  await expect(parent).toHaveCSS("filter", "opacity(0.6)", { timeout: 10_000 });
  await frame(page, "nested-open-end");
  await page.keyboard.press("Escape");
  await expect(page.locator(POPUP)).toHaveCount(2);
  await frame(page, "nested-close-mid");
  await expect(page.locator(POPUP)).toHaveCount(1, { timeout: 10_000 });
  await expect(parent).toHaveCSS("filter", "none", { timeout: 10_000 });
  await frame(page, "nested-close-end");
});
