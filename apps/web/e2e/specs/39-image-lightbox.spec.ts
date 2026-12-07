import { expect, type Locator, type Page, test } from "@playwright/test";
import { expectHydrated } from "../hydration";

const SCENE = "/dev/chat?state=types&conversation=chcv_c0types";

const SINGLE = "Final pricing hero:";
const DOWNLOAD = /download=1/;
const GRID = "And the exploration rounds:";
const ORIGINAL = /variant=full/;
const INLINE_BEHIND = /^url\("[^"]*variant=thumb[^"]*"\)/;
const APP_IMAGE = "MRR, last 12 weeks";
const APP_IMAGE_MESSAGE = "1792400580.000000";

const openScene = async (page: Page) => {
  await page.goto(SCENE);
  await expectHydrated(
    message(page, SINGLE).getByRole("button", {
      name: "Open pricing-hero.png",
    }),
    60_000
  );
};

const message = (page: Page, text: string) =>
  page.locator("[data-message]", { hasText: text }).first();

const openImage = async (page: Page, text: string, name: string) => {
  const row = message(page, text);
  await row.scrollIntoViewIfNeeded();
  const escapes: string[] = [];
  page.on("download", (download) => escapes.push(download.url()));
  page.on("popup", (popup) => escapes.push(popup.url()));
  await row
    .getByRole("button", { name: `Open ${name}` })
    .first()
    .click();
  const lightbox = page.locator("[data-lightbox]");
  await expect(lightbox).toBeVisible();
  await expect(lightbox.locator("[data-lightbox-header]")).toContainText(name);
  expect(escapes).toEqual([]);
  return lightbox;
};

test("a single image opens in the lightbox instead of downloading", async ({
  page,
}) => {
  await openScene(page);
  const lightbox = await openImage(page, SINGLE, "pricing-hero.png");
  await expect(lightbox.locator("[data-lightbox-header]")).toContainText(
    "pricing-hero.png"
  );
  const media = lightbox.locator("[data-lightbox-media] img");
  await expect(media).toBeVisible();
  await expect(lightbox.locator("[data-lightbox-step]")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
});

test("the message's image fills the lightbox while the original is still loading", async ({
  page,
}) => {
  await page.route(ORIGINAL, () => undefined);
  await openScene(page);
  const lightbox = await openImage(page, SINGLE, "pricing-hero.png");
  const media = lightbox.locator("[data-lightbox-media]");
  await expect(media).toHaveCSS("background-image", INLINE_BEHIND);
});

test("the header shows the sender and keeps its actions clickable over the desktop drag strip", async ({
  page,
}) => {
  await openScene(page);
  const lightbox = await openImage(page, SINGLE, "pricing-hero.png");
  const header = lightbox.locator("[data-lightbox-header]");
  await expect(header.getByRole("heading")).toHaveText("Sarah Kim");
  const download = header.getByRole("link", {
    name: "Download pricing-hero.png",
  });
  await expect(download).toHaveAttribute("href", DOWNLOAD);
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-desktop", "")
  );
  const region = (target: Locator) =>
    target.evaluate((node) =>
      getComputedStyle(node).getPropertyValue("app-region")
    );
  expect(await region(header)).toBe("drag");
  for (const action of await header.locator("a, button").all()) {
    expect(await region(action)).toBe("no-drag");
  }
});

test("pressing the image keeps the lightbox; pressing outside it closes", async ({
  page,
}) => {
  await openScene(page);
  const lightbox = await openImage(page, SINGLE, "pricing-hero.png");
  await lightbox.locator("[data-lightbox-media]").click();
  await expect(lightbox).toBeVisible();
  await lightbox.locator("[data-lightbox-header]").click({
    position: { x: 300, y: 10 },
  });
  await expect(lightbox).toBeVisible();
  await lightbox
    .locator("[data-lightbox-stage]")
    .click({ position: { x: 8, y: 8 } });
  await expect(lightbox).toHaveCount(0);
  await expect(message(page, SINGLE)).toBeVisible();
});

test("an app's image block opens the lightbox from the thread pane", async ({
  page,
}) => {
  await page.goto(`${SCENE}&thread=${APP_IMAGE_MESSAGE}`);
  const open = page.getByRole("button", { name: `Open ${APP_IMAGE}` });
  await expect(open).toHaveCount(2, { timeout: 60_000 });
  await open.last().click();
  const lightbox = page.locator("[data-lightbox]");
  await expect(lightbox.locator("[data-lightbox-header]")).toContainText(
    APP_IMAGE
  );
  await expect(lightbox.getByRole("img", { name: APP_IMAGE })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
});

test("an image-only grid opens the lightbox at the pressed tile and steps", async ({
  page,
}) => {
  await openScene(page);
  const row = message(page, GRID);
  await row.scrollIntoViewIfNeeded();
  await row
    .getByRole("button", { name: "Open exploration-round-2.png" })
    .click();
  const lightbox = page.locator("[data-lightbox]");
  const header = lightbox.locator("[data-lightbox-header]");
  await expect(header).toContainText("exploration-round-2.png");
  await expect(header).toContainText("2 of 6");
  await page.keyboard.press("ArrowLeft");
  await expect(header).toContainText("exploration-round-1.png");
  await expect(header).toContainText("1 of 6");
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
});
