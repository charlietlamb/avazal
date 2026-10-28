import { expect } from "@playwright/test";
import { test } from "../design-test";

const SYSTEM_FONT = /-apple-system/;
const surfaces = [
  ["chat", "/dev/chat?conversation=chcv_c0design&composer=files-ready"],
  ["mail", "/dev/mail?state=design"],
  ["calendar", "/dev/calendar"],
  ["preferences", "/dev/appearance"],
  ["dialog", "/dev/chat?dialog=create-channel"],
  ["sign-in", "/dev/desktop-sign-in"],
] as const;

for (const theme of ["light", "dark"] as const) {
  for (const [name, url] of surfaces) {
    test(`native typography · ${name} · ${theme}`, async ({ page }, info) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(url);
      await expect(page.locator("body")).toHaveCSS("font-family", SYSTEM_FONT);
      await expect(page.locator("button").first()).toBeVisible();
      if (name === "preferences") {
        await expect(page.locator("[data-skeleton]")).toHaveCount(0, {
          timeout: 30_000,
        });
      }
      if (name === "dialog") {
        await expect(page.getByRole("dialog")).toBeVisible();
      }
      await page.evaluate(() => document.fonts.ready);
      const typography = await page.evaluate(() => {
        const elements = [...document.body.querySelectorAll("*")].filter(
          (element) =>
            element.getBoundingClientRect().width > 0 &&
            [...element.childNodes].some(
              (node) =>
                node.nodeType === Node.TEXT_NODE && node.textContent?.trim()
            ) &&
            !element.closest("svg, script, style")
        );
        return {
          count: elements.length,
          mismatches: elements.flatMap((element) => {
            const font = getComputedStyle(element).fontFamily;
            return font.includes("-apple-system") || font.includes("monospace")
              ? []
              : [{ text: element.textContent?.slice(0, 60), font }];
          }),
          overflow: document.documentElement.scrollWidth > window.innerWidth,
        };
      });
      expect(typography.count).toBeGreaterThan(5);
      expect(typography.mismatches).toEqual([]);
      expect(typography.overflow).toBe(false);
      await page.screenshot({ path: info.outputPath(`${name}-${theme}.png`) });
    });
  }
}
