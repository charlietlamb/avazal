import { expect, type Page, test } from "@playwright/test";

const WEBHOOK_URL = "https://in.avazal.com/w/autumn/webhook";

async function openWebhook(page: Page) {
  await page.goto("/sources");
  await page.getByRole("button", { name: "Add source" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Search sources").fill("web");
  await dialog.getByRole("button", { name: "Webhook", exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
}

const readClipboard = (page: Page) =>
  page.evaluate(() => navigator.clipboard.readText());

test("copies the source URL by keyboard and restarts confirmation on repeat", async ({
  context,
  page,
}, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.emulateMedia({ colorScheme: "light" });
  await openWebhook(page);

  await expect(page.getByText(WEBHOOK_URL, { exact: true })).toBeVisible();
  const copy = page.getByRole("button", { name: "Copy URL", exact: true });
  const copied = page.getByRole("button", { name: "Copied", exact: true });
  await copy.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(copy).toBeFocused();

  await page.clock.install();
  await page.keyboard.press("Enter");
  await expect(copied).toBeFocused();
  await expect.poll(() => readClipboard(page)).toBe(WEBHOOK_URL);
  await page.screenshot({ path: info.outputPath("source-copied-light.png") });

  await page.clock.fastForward(900);
  await page.keyboard.press("Space");
  await page.clock.fastForward(700);
  await expect(copied).toBeFocused();
  await page.clock.fastForward(800);
  await expect(copy).toBeFocused();
});

test("never confirms a refused source URL copy", async ({ page }, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, "writeText", {
      value: () =>
        Promise.reject(new DOMException("Denied", "NotAllowedError")),
    });
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await openWebhook(page);
  await page.setViewportSize({ width: 840, height: 760 });
  await page.getByRole("button", { name: "Toggle sidebar" }).click();

  const copy = page.getByRole("button", { name: "Copy URL", exact: true });
  await expect(copy).toBeInViewport({ ratio: 1 });
  await copy.click();
  await expect(page.getByText("Couldn't copy", { exact: true })).toBeVisible();
  await expect(copy).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copied", exact: true })
  ).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath("source-copy-refused-dark-narrow.png"),
  });
});

test("copies the API endpoint and a panel link", async ({ context, page }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/settings/api-keys");
  await page.getByRole("button", { name: "Copy API", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Copied", exact: true })
  ).toBeVisible();
  await expect
    .poll(() => readClipboard(page))
    .toBe("https://api.avazal.com/v1");

  await page.goto("/chains/ENG-412");
  await page.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Copied", exact: true })
  ).toBeVisible();
  await expect.poll(() => readClipboard(page)).toBe(page.url());
});
