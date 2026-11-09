import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, message, openChat, prepareChat } from "../chat";

const PHOTO = "https://avatars.slack-edge.com/2026-11-09/4471_maya";
const PHOTO_SIZES = [72, 192, 512, 1024] as const;
const PHOTO_WIDTH = /_(\d+)\.png$/;
const PHOTO_DELAY_MS = 600;
const DIRECTORY_READS = /\/v1\/chat\/workspaces\/[^/]+\/(members|dms|sidebar)/;
const GENERAL = /^general( \d+)?$/;
const VENUE = "can you book the venue in";

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const withMayaPhoto = (value: Json): Json => {
  if (Array.isArray(value)) {
    return value.map(withMayaPhoto);
  }
  if (value === null || typeof value !== "object") {
    return value;
  }
  const entries = Object.entries(value).map(
    ([key, inner]) => [key, withMayaPhoto(inner)] as const
  );
  const copy = Object.fromEntries(entries);
  if (copy.externalId === "U0MAYA" && "avatarUrl" in copy) {
    copy.avatarUrl = `${PHOTO}_192.png`;
    copy.avatarImages = PHOTO_SIZES.map((width) => ({
      url: `${PHOTO}_${width}.png`,
      width,
    }));
  }
  return copy;
};

const servePhotos = async (page: Page) => {
  await page.route(`${PHOTO}_*.png`, async (route) => {
    const width = PHOTO_WIDTH.exec(route.request().url())?.[1] ?? "1";
    await new Promise((resolve) => setTimeout(resolve, PHOTO_DELAY_MS));
    await route.fulfill({
      contentType: "image/svg+xml",
      headers: { "cache-control": "public, max-age=3600" },
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}"><rect width="100%" height="100%" fill="#7a8"/></svg>`,
    });
  });
  await page.route(DIRECTORY_READS, async (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    const response = await route.fetch();
    const type = response.headers()["content-type"] ?? "";
    if (!type.includes("json")) {
      return route.fulfill({ response });
    }
    return route.fulfill({
      response,
      json: withMayaPhoto(await response.json()),
    });
  });
};

/* Samples Maya's profile photo every frame so a single frame of initials is caught. */
const recordProfilePhoto = (page: Page) =>
  page.addInitScript(() => {
    const frames: string[] = [];
    Object.assign(window, { profilePhotoFrames: frames });
    const sample = () => {
      const pane = document.querySelector('aside[aria-label="Profile"]');
      const photo = pane?.querySelector(".max-w-85");
      if (
        pane?.textContent?.includes("Maya Chen") &&
        photo &&
        photo.closest("[data-skeleton]") === null
      ) {
        const image = photo.querySelector("img");
        const painted = image?.complete === true && image.naturalWidth > 0;
        const initials = (photo.textContent ?? "").trim() !== "";
        if (painted) {
          frames.push("photo");
        } else {
          frames.push(initials ? "initials" : "blank");
        }
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

const takeFrames = (page: Page) =>
  page.evaluate(() => {
    const frames = (window as unknown as { profilePhotoFrames: string[] })
      .profilePhotoFrames;
    return frames.splice(0);
  });

const profile = (page: Page) =>
  page.getByRole("complementary", { name: "Profile" });

const expectPhotoOnly = async (page: Page) => {
  await expect(profile(page).locator(`img[src^="${PHOTO}"]`)).toBeVisible();
  await expect
    .poll(() =>
      profile(page)
        .locator(`img[src^="${PHOTO}"]`)
        .evaluate((image: HTMLImageElement) => image.naturalWidth)
    )
    .toBeGreaterThan(0);
  const frames = await takeFrames(page);
  expect(frames.at(-1)).toBe("photo");
  expect(frames.filter((frame) => frame === "initials")).toEqual([]);
};

const openMaya = async (page: Page) => {
  await message(page, VENUE).getByRole("link", { name: "@Maya Chen" }).click();
  await expect(profile(page)).toContainText("Maya Chen");
};

test("a profile with a photo never shows initials while it opens", async ({
  page,
}) => {
  await servePhotos(page);
  await recordProfilePhoto(page);
  await openChat(page, "/chat");
  await page
    .locator("[data-design=chat-sidebar]")
    .getByRole("link", { name: GENERAL })
    .click();
  await expect(message(page, VENUE)).toBeVisible();
  await openMaya(page);
  await expectPhotoOnly(page);

  await profile(page).getByLabel("Close profile").click();
  await expect(profile(page)).toHaveCount(0);
  await openMaya(page);
  await expectPhotoOnly(page);

  await page.reload();
  await expect(profile(page)).toContainText("Maya Chen");
  await expectPhotoOnly(page);
});
