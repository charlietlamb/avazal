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

test("stacked images in a channel open at the clicked image", async ({
  page,
}) => {
  await page.goto(`${SCENE}&message=${APP_IMAGE_MESSAGE}`);
  const open = message(page, APP_IMAGE).getByRole("button", {
    name: "Open Avazal",
  });
  await expectHydrated(open, 60_000);
  await open.focus();
  await page.keyboard.press("Enter");
  const lightbox = page.getByRole("dialog", { name: "Avazal" });
  await expect(lightbox.getByRole("img", { name: "Avazal" })).toBeVisible();
  await expect(
    lightbox.getByRole("button", { name: "Next image" })
  ).toHaveCount(0);
  await lightbox.getByRole("button", { name: "Previous image" }).click();
  await expect(lightbox).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: APP_IMAGE })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-lightbox]")).toHaveCount(0);
  await expect(open).toBeFocused();
});

test("a thread reply previews its own image blocks across attachments", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto(`${SCENE}&thread=${APP_IMAGE_MESSAGE}`);
  const open = page
    .locator('[data-message="1792400610.000000"]')
    .getByRole("button", {
      name: "Open Avazal",
    });
  await expectHydrated(open, 60_000);
  await open.click();
  const lightbox = page.locator("[data-lightbox]");
  const previous = lightbox.getByRole("button", { name: "Previous image" });
  const next = lightbox.getByRole("button", { name: "Next image" });
  await expect(lightbox).toHaveAccessibleName("Avazal");
  await expect(previous).toBeVisible();
  await next.click();
  await expect(lightbox).toHaveAccessibleName("Pricing variation");
  await expect(next).toHaveCount(0);
  await expect(lightbox).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(lightbox).toHaveAccessibleName("Pricing variation");
  await page.keyboard.press("ArrowLeft");
  await expect(lightbox).toHaveAccessibleName("Avazal");
  await page.keyboard.press("ArrowLeft");
  await expect(lightbox).toHaveAccessibleName(APP_IMAGE);
  await expect(previous).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");
  await expect(lightbox).toHaveAccessibleName(APP_IMAGE);
  await lightbox.getByRole("button", { name: "Close" }).click();
  await expect(lightbox).toHaveCount(0);
  await expect(open).toBeFocused();

  const single = page
    .locator('[data-message="1792400670.000000"]')
    .getByRole("button", {
      name: `Open ${APP_IMAGE}`,
    });
  await single.click();
  await expect(lightbox.getByRole("img", { name: APP_IMAGE })).toBeVisible();
  await expect(lightbox.locator("[data-lightbox-step]")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(lightbox).toHaveAccessibleName(APP_IMAGE);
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

test("uploaded and app images share a lightbox without including the shared message", async ({
  page,
}) => {
  await openScene(page);
  const upload = page.getByRole("button", { name: "Open mixed-upload.png" });
  const row = page.locator("[data-message]").filter({ has: upload });
  const app = row.getByRole("button", { name: `Open ${APP_IMAGE}` });
  await app.click();
  const lightbox = page.locator("[data-lightbox]");
  const previous = lightbox.getByRole("button", { name: "Previous image" });
  const next = lightbox.getByRole("button", { name: "Next image" });
  await expect(lightbox.getByRole("img", { name: APP_IMAGE })).toBeVisible();
  await expect(next).toHaveCount(0);

  await previous.click();
  await expect(lightbox).toHaveAccessibleName("Sarah Kim");
  await expect(lightbox.locator("[data-lightbox-header]")).toContainText(
    "mixed-upload.png"
  );
  await expect(
    lightbox.getByRole("img", { name: "mixed-upload.png" })
  ).toHaveAttribute("src", ORIGINAL);
  await expect(
    lightbox.getByRole("link", { name: "Go to message" })
  ).toBeVisible();
  const download = lightbox.getByRole("link", {
    name: "Download mixed-upload.png",
  });
  await expect(download).toHaveAttribute("href", DOWNLOAD);
  await expect(previous).toHaveCount(0);
  await expect(lightbox).toBeFocused();
  await download.focus();
  await page.keyboard.press("ArrowRight");
  await expect(lightbox).toHaveAccessibleName(APP_IMAGE);
  await expect(lightbox).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
  await expect(app).toBeFocused();

  await upload.click();
  await expect(lightbox).toHaveAccessibleName("Sarah Kim");
  await expect(lightbox.locator("[data-lightbox-header]")).toContainText(
    "mixed-upload.png"
  );
  await next.click();
  await expect(lightbox).toHaveAccessibleName(APP_IMAGE);
  await page.keyboard.press("Escape");
  await expect(upload).toBeFocused();

  await row.getByRole("button", { name: "Open shared-upload.png" }).click();
  await expect(
    lightbox.getByRole("img", { name: "shared-upload.png" })
  ).toBeVisible();
  await expect(lightbox.locator("[data-lightbox-step]")).toHaveCount(0);
});
