import { expect, type Page, test } from "@playwright/test";
import { FULL_MOTION, REDUCED_MOTION } from "../motion";

const CYCLE = "/dev/chat?state=design&scene=typing-cycle";
const STEP_MS = 15_000;
const LINE_PX = 20;
const IDLE = /^$/;
const ONE = /^\w+ is typing$/;
const TWO = /^\w+ and \w+ are typing$/;
const MANY = /^\w+, \w+ and 2 others are typing$/;

const typingLine = (page: Page) => page.locator("[data-typing-line]").first();

const layout = (page: Page) =>
  page.evaluate(() => {
    const box = (selector: string) => {
      const nodes = document.querySelectorAll(selector);
      const node = nodes.item(nodes.length - 1);
      const rect = node?.getBoundingClientRect();
      return rect === undefined
        ? null
        : [rect.x, rect.y, rect.width, rect.height];
    };
    return {
      composer: box("[data-composer-card]"),
      lastMessage: box("[data-message]"),
      line: box("[data-typing-line]"),
      send: box("[data-composer-card] button:last-of-type"),
    };
  });

const reach = async (page: Page, text: RegExp) => {
  await expect(typingLine(page)).toHaveText(text, { timeout: STEP_MS });
  return layout(page);
};

for (const width of [1280, 360]) {
  test.describe(`typing line at ${width}px`, () => {
    test.use({ ...FULL_MOTION, viewport: { width, height: 800 } });

    test("1, 2 and 3+ typers sit above the composer and never move it or the stream", async ({
      page,
    }) => {
      await page.goto(CYCLE);
      const idle = await reach(page, IDLE);
      expect(idle.composer).not.toBeNull();
      expect(idle.lastMessage).not.toBeNull();
      for (const text of [ONE, TWO, MANY, IDLE]) {
        expect(await reach(page, text)).toEqual(idle);
      }

      await expect(typingLine(page)).toHaveText(ONE, { timeout: STEP_MS * 2 });
      const label = typingLine(page).locator(":scope > div");
      await expect(label).toHaveCSS("opacity", "1");
      await expect(label).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(typingLine(page)).toHaveCSS("position", "absolute");
      await expect(typingLine(page)).toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)"
      );
      const [lineX, lineY, lineW, lineH] = idle.line ?? [];
      const [cardX, cardY, cardW] = idle.composer ?? [];
      expect(lineH).toBe(LINE_PX);
      expect(lineY).toBe((cardY ?? 0) - LINE_PX);
      expect([lineX, lineW]).toEqual([cardX, cardW]);
      const labelBox = await label.boundingBox();
      expect(labelBox?.width).toBeLessThan((lineW ?? 0) / 2);
      const text = await typingLine(page)
        .locator(".truncate")
        .evaluate((node) => ({
          height: node.getBoundingClientRect().height,
          left: node.getBoundingClientRect().left,
        }));
      const editor = await page
        .locator("[data-composer-card] [contenteditable]")
        .first()
        .evaluate((node) => {
          const style = getComputedStyle(node);
          return (
            node.getBoundingClientRect().left +
            Number.parseFloat(style.paddingLeft)
          );
        });
      expect(text.left).toBe(editor);
      expect(text.height).toBeLessThanOrEqual(LINE_PX);
    });
  });
}

test.describe("typing line with reduced motion", () => {
  test.use(REDUCED_MOTION);

  test("dots hold still at 1, 0.6 and 0.3", async ({ page }) => {
    await page.goto("/dev/chat?state=design&scene=typing");
    await expect(typingLine(page)).toHaveText(ONE);
    const dots = typingLine(page).locator("[aria-hidden] > span");
    await expect(dots).toHaveCount(3);
    expect(
      await dots.evaluateAll((nodes) =>
        nodes.map((node) => ({
          animation: getComputedStyle(node).animationName,
          opacity: getComputedStyle(node).opacity,
        }))
      )
    ).toEqual([
      { animation: "none", opacity: "1" },
      { animation: "none", opacity: "0.6" },
      { animation: "none", opacity: "0.3" },
    ]);
  });
});
