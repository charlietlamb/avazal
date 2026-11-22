import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";
import { FULL_MOTION } from "../motion";

test.use(FULL_MOTION);

interface Frame {
  readonly confirmed: boolean;
  readonly height: number;
  readonly rows: readonly string[];
}

interface FrameWindow {
  __frames?: Frame[];
  __sampling?: boolean;
}

const sample = (page: Page) =>
  page.evaluate(() => {
    const store = window as FrameWindow;
    store.__frames = [];
    store.__sampling = true;
    const tick = () => {
      if (!store.__sampling) {
        return;
      }
      const scroller = document
        .querySelector("[data-index]")
        ?.closest(".overflow-y-auto");
      store.__frames?.push({
        confirmed: document.querySelector("[data-outbox]") === null,
        height: scroller?.scrollHeight ?? 0,
        rows: [...document.querySelectorAll("[data-index]")].map((row) => {
          const box = row.getBoundingClientRect();
          return `${row.getAttribute("data-index")}:${Math.round(box.top)}:${Math.round(box.height)}`;
        }),
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

const frames = (page: Page) =>
  page.evaluate(() => {
    const store = window as FrameWindow;
    store.__sampling = false;
    return store.__frames ?? [];
  });

test("confirming a sent message moves no row in the stream", async ({
  page,
}) => {
  await page.goto("/dev/chat?state=paper&conversation=chcv_c0design");
  const box = page.getByRole("textbox", { name: "Message #design" });
  await box.click();
  await box.fill("Shipping the Harbor export today");
  await sample(page);
  await box.press("Enter");
  await expect(page.locator("[data-outbox]")).toHaveCount(1);
  await expect(page.locator("[data-outbox]")).toHaveCount(0);
  await page.waitForTimeout(300);
  const sent = (await frames(page)).filter((frame) => frame.rows.length > 0);
  const pending = sent.filter((frame) => !frame.confirmed).at(-1);
  const confirmed = sent.at(-1);
  expect(pending).toBeDefined();
  expect(confirmed?.confirmed).toBe(true);
  expect(confirmed?.height).toBe(pending?.height);
  expect(confirmed?.rows).toEqual(pending?.rows);
});
