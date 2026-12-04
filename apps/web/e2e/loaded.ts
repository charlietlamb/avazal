import { expect, type Locator, type Page } from "@playwright/test";

export const BUSY = "[data-skeleton], [data-measuring], [aria-busy=true]";

export const shellOf = (page: Page, path: string) =>
  page.locator(
    path.startsWith("/w/settings")
      ? 'nav[aria-label="Settings"]'
      : '[data-design="tab-bar"]'
  );

export const expectLoaded = async (page: Page, ready: Locator) => {
  await expect(ready).toBeVisible();
  await expect(page.locator(BUSY)).toHaveCount(0);
};
