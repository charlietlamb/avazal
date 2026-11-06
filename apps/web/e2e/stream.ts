import { expect, type Locator, type Page } from "@playwright/test";

const scrollUp = (page: Page) =>
  page
    .locator("[data-message]")
    .first()
    .evaluate((row) => {
      let scroller = row.parentElement;
      while (
        scroller !== null &&
        getComputedStyle(scroller).overflowY !== "auto"
      ) {
        scroller = scroller.parentElement;
      }
      scroller?.scrollBy(0, -scroller.clientHeight);
    });

export const reveal = async (target: Locator) => {
  await expect
    .poll(async () => {
      if ((await target.count()) > 0) {
        return true;
      }
      await scrollUp(target.page());
      return false;
    })
    .toBe(true);
  await target.scrollIntoViewIfNeeded();
};
