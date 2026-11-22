import { expect } from "@playwright/test";
import { test } from "../design-test";
import { reveal } from "../stream";

const DESIGN = /^design$/;
const BILLING = /BIL-212/;
const HUDDLE = /^Huddle in #design/;

for (const theme of ["light", "dark"] as const) {
  test.describe(theme, () => {
    test.use({ viewport: { width: 1024, height: 600 }, colorScheme: theme });
    test("profile leaves the conversation title readable and header controls contained", async ({
      page,
    }) => {
      await page.goto(
        "/dev/chat?state=paper&conversation=chcv_c0design&profile=U0PRIYA"
      );
      const header = page
        .locator("header")
        .filter({ has: page.getByTitle(HUDDLE) });
      await expect(header).toBeVisible();
      const name = header.locator("span.truncate").filter({ hasText: DESIGN });
      const width = await name.evaluate((e) => e.getBoundingClientRect().width);
      expect(
        width,
        "channel title has collapsed to zero width"
      ).toBeGreaterThan(20);
      const overflow = await header.evaluate((e) =>
        [...e.children]
          .filter(
            (c) =>
              c.getBoundingClientRect().right >
              e.getBoundingClientRect().right + 1
          )
          .map((c) => c.textContent)
      );
      expect(overflow).toEqual([]);
    });
    test("message timestamp meets normal-text contrast", async ({ page }) => {
      await page.goto("/dev/chat?state=paper&conversation=chcv_c0design");
      const time = page.locator("[data-message] time").first();
      await expect(time).toBeVisible();
      const colors = await time.evaluate((e) => {
        let p: Element | null = e;
        let bg = "";
        while (p) {
          bg = getComputedStyle(p).backgroundColor;
          if (bg !== "rgba(0, 0, 0, 0)") {
            break;
          }
          p = p.parentElement;
        }
        return [getComputedStyle(e).color, bg];
      });
      const luminance = (s: string) => {
        const rgb = (s.match(/[\d.]+/g) ?? [])
          .slice(0, 3)
          .map(Number)
          .map((n) => n / 255)
          .map((n) =>
            n <= 0.040_45 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
          );
        return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
      };
      const [a, b] = colors.map(luminance);
      expect(
        (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      ).toBeGreaterThanOrEqual(4.5);
    });

    async function openTypes(page: import("@playwright/test").Page) {
      await page.goto(
        "/dev/chat?state=types&conversation=chcv_c0types&profile=U0PRIYA"
      );
      await expect(page.locator("[data-message]").first()).toBeVisible();
    }
    test("code and Copy control stay inside the message column", async ({
      page,
    }) => {
      await openTypes(page);
      const row = page
        .locator("[data-message]")
        .filter({ hasText: "The retry was swallowing the error:" });
      await reveal(row);
      const copy = row.getByRole("button", { name: "Copy code", exact: true });
      const column = await row.evaluate((e) => e.getBoundingClientRect().right);
      const button = await copy.evaluate(
        (e) => e.getBoundingClientRect().right
      );
      await page.screenshot({
        path: test.info().outputPath("code-overflow.png"),
      });
      expect(button).toBeLessThanOrEqual(column);
    });
    test("app message link does not cover its action", async ({ page }) => {
      await openTypes(page);
      const row = page
        .locator("[data-message]")
        .filter({ hasText: "BIL-212 Hide proration" });
      await reveal(row);
      const link = row.getByRole("link", { name: BILLING });
      const action = row.getByText("Start work", { exact: true });
      const a = await link.evaluate((e) => e.getBoundingClientRect().toJSON());
      const b = await action.evaluate((e) =>
        e.getBoundingClientRect().toJSON()
      );
      await page.screenshot({
        path: test.info().outputPath("action-overlap.png"),
      });
      const overlap =
        Math.max(
          0,
          Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
        ) *
        Math.max(
          0,
          Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
        );
      expect(overlap, "link and action occupy the same pixels").toBe(0);
    });
  });
}
