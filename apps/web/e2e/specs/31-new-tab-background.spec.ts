import { expect, type Page, test } from "@playwright/test";
import { openNewTab } from "../new-tab";

const PIXEL = Buffer.from(
  "UklGRjYAAABXRUJQVlA4ICoAAACQAQCdASoCAAIAAgA0JaACdLoAA5gA/u4KZ/43jwK8l2V/+tt383sqAAA=",
  "base64"
);

const RED_BLUE_GIF = Buffer.from(
  "R0lGODlhCAAIAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQADwAAACwAAAAACAAIAAAIDwABCBxIsKDBgwgTKkwYEAAh+QQBDwABACwAAAAACAAIAIEAAP8AAAAAAAAAAAAIDwABCBxIsKDBgwgTKkwYEAA7",
  "base64"
);

const BLOB_URL = /^blob:/;

const GLOW = '[data-design="glow-dither"]';

test("new tab search opens when typing anywhere and settles back on Escape", async ({
  page,
}) => {
  await openNewTab(page);
  const search = page.getByRole("combobox", { name: "Search commands" });
  const results = page.locator('[data-design="new-tab-search-results"]');
  await expect(search).toBeFocused();
  const resting = await search.boundingBox();

  await page.keyboard.type("ca");
  await expect(search).toHaveValue("ca");
  await expect(results).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(results).toHaveCount(0);
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  expect(await search.boundingBox()).toEqual(resting);

  await page
    .locator('[data-design="new-tab"]')
    .click({ position: { x: 40, y: 200 } });
  await expect(results).toHaveCount(0);
  await expect(search).toBeFocused();
  await page.keyboard.type("x");
  await expect(search).toHaveValue("x");
  await expect(results).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "New tab background" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page
    .locator('[data-design="new-tab"]')
    .click({ position: { x: 40, y: 200 } });
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.type("ca");
  await expect(search).toHaveValue("ca");
  await expect(page.locator('[data-design="new-tab"]')).toBeVisible();
});

test("new tab greeting stays put for the tab and changes for the next one", async ({
  page,
}) => {
  await openNewTab(page);
  const greeting = page.locator('[data-design="new-tab-greeting"]');
  const search = page.getByRole("combobox", { name: "Search commands" });
  await expect(greeting).toBeVisible();
  const first = await greeting.textContent();
  expect(first).toBeTruthy();
  const box = await greeting.boundingBox();
  const bar = await search.boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThan(bar?.y ?? 0);

  await page.setViewportSize({ width: 1024, height: 700 });
  await page.evaluate(() => document.documentElement.classList.toggle("dark"));
  await page.keyboard.type("ca");
  await expect(greeting).toHaveCSS("opacity", "0");
  await page.keyboard.press("Escape");
  await expect(greeting).toHaveCSS("opacity", "1");
  await expect(greeting).toHaveText(first ?? "");

  await page.locator("[data-tab-new]").click();
  await expect(greeting).toHaveText(first ?? "");

  const tab = page.locator("[data-tab-id]").filter({ hasText: "New tab" });
  await tab.hover();
  await tab.locator("[data-tab-close]").click();
  await page.locator("[data-tab-new]").click();
  await expect(search).toBeFocused();
  await expect(greeting).not.toHaveText(first ?? "");
});

const overlapFrames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let overlaps = 0;
        const end = performance.now() + 800;
        const tick = () => {
          const title = document.querySelector(
            '[data-design="new-tab-greeting"]'
          );
          const below = [
            document.querySelector('[data-design="new-tab-search"]'),
            document.querySelector('[data-design="new-tab-search-results"]'),
          ];
          if (title && Number(getComputedStyle(title).opacity) > 0.02) {
            const bottom = title.getBoundingClientRect().bottom;
            for (const other of below) {
              if (other && bottom > other.getBoundingClientRect().top) {
                overlaps += 1;
              }
            }
          }
          if (performance.now() < end) {
            requestAnimationFrame(tick);
          } else {
            resolve(overlaps);
          }
        };
        requestAnimationFrame(tick);
      })
  );

test("new tab greeting never overlaps the bar or palette while it opens and closes", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openNewTab(page);
  const greeting = page.locator('[data-design="new-tab-greeting"]');
  await expect(greeting).toHaveCSS("opacity", "1");

  const opening = overlapFrames(page);
  await page.keyboard.press("ControlOrMeta+k");
  expect(await opening).toBe(0);
  await expect(greeting).toHaveCSS("opacity", "0");

  const closing = overlapFrames(page);
  await page.keyboard.press("Escape");
  expect(await closing).toBe(0);
  await expect(greeting).toHaveCSS("opacity", "1");
});

test("new tab background uploads, survives a reload and can be removed", async ({
  page,
}) => {
  await openNewTab(page);
  const backdrop = page.locator('[data-design="new-tab-backdrop"]');
  await expect(backdrop.locator("img")).toHaveCount(0);
  await expect(backdrop.locator(GLOW)).toBeVisible();
  await page
    .getByLabel("Upload background")
    .setInputFiles({ name: "bg.webp", mimeType: "image/webp", buffer: PIXEL });
  await expect(backdrop.locator("img")).toBeVisible();

  await openNewTab(page);
  await expect(backdrop.locator("img")).toBeVisible();

  await page.getByRole("button", { name: "New tab background" }).click();
  await page.getByRole("menuitem", { name: "Remove background" }).click();
  await expect(backdrop.locator("img")).toHaveCount(0);
  await expect(backdrop.locator(GLOW)).toBeVisible();
});

test("an animated GIF background keeps playing through the dither", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openNewTab(page);
  await page.getByLabel("Upload background").setInputFiles({
    name: "bg.gif",
    mimeType: "image/gif",
    buffer: RED_BLUE_GIF,
  });
  const canvas = page.locator('[data-design="new-tab-backdrop"] canvas');
  await expect(canvas).toBeVisible();
  const seen = new Set<string>();
  await expect
    .poll(
      async () => {
        seen.add(
          await canvas.evaluate((element: HTMLCanvasElement) => {
            const { data } = element
              .getContext("2d")
              ?.getImageData(0, 0, element.width, element.height) ?? {
              data: [],
            };
            let red = 0;
            let blue = 0;
            for (let i = 0; i < data.length; i += 4) {
              red += data[i] ?? 0;
              blue += data[i + 2] ?? 0;
            }
            return red > blue ? "red" : "blue";
          })
        );
        return seen.size;
      },
      { intervals: [50], timeout: 5000 }
    )
    .toBe(2);

  await openNewTab(page);
  await expect(
    page.locator('[data-design="new-tab-backdrop"] img')
  ).toHaveAttribute("src", BLOB_URL);
});

test("new tab search works when an animated background fails to load", async ({
  page,
}, info) => {
  const backgroundPath = "/e2e-unavailable-background.gif";
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript((path) => {
    const createObjectURL = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (source) =>
      source instanceof Blob && source.type === "image/gif"
        ? new URL(path, location.origin).href
        : createObjectURL(source);
  }, backgroundPath);
  await page.route(`**${backgroundPath}`, (route) =>
    route.fulfill({ status: 404 })
  );
  await openNewTab(page, "dark");

  const failedFetch = page.waitForResponse(
    (response) =>
      response.url().endsWith(backgroundPath) &&
      response.request().resourceType() === "fetch" &&
      response.status() === 404
  );
  await page.getByLabel("Upload background").setInputFiles({
    name: "bg.gif",
    mimeType: "image/gif",
    buffer: RED_BLUE_GIF,
  });
  await failedFetch;

  const search = page.getByRole("combobox", { name: "Search commands" });
  await search.fill("ca");
  await expect(search).toHaveValue("ca");
  await expect(
    page.locator('[data-design="new-tab-search-results"]')
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("broken-background.png") });
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
});
