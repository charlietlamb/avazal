import { expect, type Locator, type Page, test } from "@playwright/test";
import { serveIdentities } from "../identities";
import { FULL_MOTION, REDUCED_MOTION } from "../motion";

const SLOW = 0.1;
const DESIGN = "/dev/chat?state=design&conversation=chcv_c0design";
const MID_EXIT_MS = 750;
const POPUP = "[data-slot=dialog-content]";
const MEDIA = "/dev/chat?state=types&conversation=chcv_c0types";
const MID_ENTER_MS = 1000;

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

const durations = (element: Locator) =>
  element.evaluate((node) =>
    node
      .getAnimations({ subtree: true })
      .map((animation) => Number(animation.effect?.getTiming().duration))
  );

const openLightbox = async (page: Page) => {
  await page.goto(MEDIA);
  const thumb = page
    .getByRole("button", { name: "Open pricing-hero.png" })
    .first();
  await expect(thumb).toBeVisible({ timeout: 60_000 });
  await thumb.scrollIntoViewIfNeeded();
  await slowDown(page);
  await thumb.click();
  const lightbox = page.locator("[data-lightbox]");
  await expect(lightbox).toBeAttached();
  return lightbox;
};

const openNewMessage = async (page: Page) => {
  await page.goto(DESIGN);
  await expect(page.getByRole("button", { name: "New message" })).toBeVisible();
  await slowDown(page);
  await page.getByRole("button", { name: "New message" }).click();
  const popup = page.locator(POPUP);
  await expect(popup).toBeAttached();
  return popup;
};

const closeMidway = async (page: Page, popup: Locator) => {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(MID_EXIT_MS);
  await expect(popup).toBeAttached();
  await expect(popup).toHaveAttribute("data-ending-style", "");
};

const frame = async (page: Page, name: string) => {
  const path = test.info().outputPath(`${name}.png`);
  await page.screenshot({ path });
  await test.info().attach(name, { contentType: "image/png", path });
};

test.describe("full motion", () => {
  test.use(FULL_MOTION);

  test("a store-driven dialog plays its entrance and stays mounted through its exit", async ({
    page,
  }) => {
    const popup = await openNewMessage(page);
    expect(await running(popup)).toEqual(
      expect.arrayContaining(["opacity", "scale"])
    );
    await frame(page, "open-start");
    await expect(popup).toHaveCSS("opacity", "1", { timeout: 10_000 });
    await frame(page, "open-end");
    await closeMidway(page, popup);
    expect(await running(popup)).toEqual(
      expect.arrayContaining(["opacity", "scale"])
    );
    await frame(page, "close-mid");
    await expect(popup).not.toBeAttached({ timeout: 10_000 });
    await frame(page, "close-end");
  });

  test("a dialog opened from local state keeps its content through its exit and reopens from where it is", async ({
    page,
  }) => {
    await serveIdentities(page, {});
    await page.goto("/w/settings/agents");
    const create = page.getByRole("button", { name: "New identity" });
    await expect(create).toBeVisible({ timeout: 60_000 });
    await slowDown(page);
    await create.click();
    const popup = page.locator(POPUP);
    await expect(popup).toHaveCSS("opacity", "1", { timeout: 10_000 });
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.waitForTimeout(MID_EXIT_MS);
    await expect(popup).toHaveAttribute("data-ending-style", "");
    await expect(popup).toContainText("New identity");
    await frame(page, "settings-close-mid");
    await create.click();
    await expect(popup).toHaveCount(1);
    await expect(popup).not.toHaveAttribute("data-ending-style");
    expect(
      Number(await popup.evaluate((node) => getComputedStyle(node).opacity))
    ).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(popup).not.toBeAttached({ timeout: 10_000 });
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
    await expect(parent).toHaveCSS("filter", "opacity(0.6)", {
      timeout: 10_000,
    });
    await frame(page, "nested-open-end");
    await page.keyboard.press("Escape");
    await expect(page.locator(POPUP)).toHaveCount(2);
    await frame(page, "nested-close-mid");
    await expect(page.locator(POPUP)).toHaveCount(1, { timeout: 10_000 });
    await expect(parent).toHaveCSS("filter", "none", { timeout: 10_000 });
    await frame(page, "nested-close-end");
  });

  test("the lightbox fades in over its backdrop while the image scales from the centre, and leaves faster", async ({
    page,
  }) => {
    const lightbox = await openLightbox(page);
    await frame(page, "lightbox-open-start");
    const stage = lightbox.locator("[data-lightbox-stage]");
    expect(await running(lightbox)).toContain("opacity");
    expect(await running(stage)).toContain("scale");
    const enter = Math.max(...(await durations(lightbox)));
    await page.waitForTimeout(MID_ENTER_MS);
    await frame(page, "lightbox-open-mid");
    await expect(lightbox).toHaveCSS("opacity", "1", { timeout: 10_000 });
    await frame(page, "lightbox-open-end");
    await closeMidway(page, lightbox);
    expect(await running(lightbox)).toContain("opacity");
    expect(Math.max(...(await durations(lightbox)))).toBeLessThan(enter);
    await frame(page, "lightbox-close-mid");
    await expect(lightbox).not.toBeAttached({ timeout: 10_000 });
    await frame(page, "lightbox-close-end");
  });
});

test.describe("reduced motion", () => {
  test.use(REDUCED_MOTION);

  test("a dialog only fades in and out", async ({ page }) => {
    const popup = await openNewMessage(page);
    expect(await running(popup)).toEqual(["opacity"]);
    await frame(page, "reduced-open-start");
    await expect(popup).toHaveCSS("opacity", "1", { timeout: 10_000 });
    await closeMidway(page, popup);
    expect(await running(popup)).toEqual(["opacity"]);
    await frame(page, "reduced-close-mid");
    await expect(popup).not.toBeAttached({ timeout: 10_000 });
  });

  test("the lightbox only fades", async ({ page }) => {
    const lightbox = await openLightbox(page);
    await frame(page, "lightbox-reduced-start");
    expect(await running(lightbox)).toContain("opacity");
    expect(await running(lightbox.locator("[data-lightbox-stage]"))).toEqual(
      []
    );
  });
});
