import { expect, type Locator, test } from "@playwright/test";
import { FULL_MOTION, REDUCED_MOTION } from "../motion";
import {
  distanceFromBottom,
  scrollAboveBottom,
  scrollToEnd,
} from "../stream-scroll";

const CYCLE =
  "/dev/chat?state=design&scene=typing-cycle&conversation=chcv_c0design";
const THREAD_CYCLE = `${CYCLE}&thread=%221792399200.000000%22`;
const STEP_MS = 15_000;
const LINE_PX = 20;
const IDLE = /^$/;
const ONE = /^\w+ is typing$/;
const TWO = /^\w+ and \w+ are typing$/;
const MANY = /^\w+, \w+ and 2 others are typing$/;
const TRANSPARENT = "rgba(0, 0, 0, 0)";

const layout = (footer: Locator) =>
  footer.evaluate((element) => {
    const view = element.previousElementSibling;
    const box = (node: Element | null | undefined) =>
      node?.getBoundingClientRect().toJSON();
    return {
      composer: box(element.querySelector("[data-composer-card]")),
      lastMessage: box(
        [...(view?.querySelectorAll("[data-message]") ?? [])].at(-1)
      ),
      line: box(element.querySelector("[data-typing-line]")),
      scrollTop: view?.scrollTop,
      send: box(
        element.querySelector('[data-composer-card] [data-design="send"]')
      ),
      view: box(view),
    };
  });

for (const { surface, width, scrolled } of [
  { surface: "channel", width: 1280, scrolled: false },
  { surface: "channel", width: 360, scrolled: false },
  { surface: "channel", width: 1280, scrolled: true },
  { surface: "thread", width: 1280, scrolled: false },
  { surface: "thread", width: 1280, scrolled: true },
]) {
  test.describe(`${surface} typing at ${width}px, ${scrolled ? "reading history" : "at newest"}`, () => {
    test.use({
      ...FULL_MOTION,
      viewport: { width, height: surface === "thread" && scrolled ? 395 : 440 },
    });

    test("keeps the reserved lane clear and the viewport and composer still", async ({
      page,
    }) => {
      const thread = surface === "thread";
      await page.goto(thread ? THREAD_CYCLE : CYCLE);
      const footer = thread
        ? page
            .getByRole("complementary", { name: "Thread" })
            .locator("[data-stream-footer]")
        : page.locator("[data-stream-footer]");
      const line = footer.locator("[data-typing-line]");
      const scroller = footer.locator("xpath=preceding-sibling::*[1]");
      await expect(scroller).toHaveCSS("overflow-y", "auto");
      await expect(line).toHaveAttribute("aria-live", "polite");
      await page.evaluate(() => document.fonts.ready);

      if (scrolled) {
        await scrollAboveBottom(scroller, 70);
      } else {
        await scrollToEnd(scroller);
        await expect
          .poll(() => distanceFromBottom(scroller))
          .toBeLessThanOrEqual(1);
      }

      await expect(line).toHaveText(IDLE, { timeout: STEP_MS });
      const idle = await layout(footer);
      expect(idle.composer).toBeDefined();
      expect(idle.send).toBeDefined();
      expect(idle.lastMessage).toBeDefined();
      expect(idle.line.height).toBe(LINE_PX);
      expect(idle.line.top).toBe(idle.view.bottom);
      expect(idle.line.bottom).toBe(idle.composer.top);
      expect([idle.line.left, idle.line.width]).toEqual([
        idle.composer.left,
        idle.composer.width,
      ]);
      if (!scrolled) {
        expect(idle.lastMessage.bottom).toBeLessThanOrEqual(idle.line.top);
      }

      for (const text of [ONE, TWO, MANY, IDLE]) {
        await expect(line).toHaveText(text, { timeout: STEP_MS });
        expect(await layout(footer)).toEqual(idle);
        if (text === ONE) {
          const label = line.locator(":scope > div");
          await expect(label).toHaveCSS("opacity", "1");
          await expect(label).toHaveCSS("background-color", TRANSPARENT);
          await expect(line).toHaveCSS("background-color", TRANSPARENT);
          await expect(footer).toHaveCSS("background-image", "none");
          const textBox = await label.locator(".truncate").boundingBox();
          const editorLeft = await footer
            .locator("[data-composer-card] [contenteditable]")
            .evaluate(
              (node) =>
                node.getBoundingClientRect().left +
                Number.parseFloat(getComputedStyle(node).paddingLeft)
            );
          expect(textBox?.x).toBe(editorLeft);
          expect(textBox?.height).toBeLessThanOrEqual(LINE_PX);
        }
      }
    });
  });
}

test.describe("typing line with reduced motion", () => {
  test.use(REDUCED_MOTION);

  test("dots hold still at 1, 0.6 and 0.3", async ({ page }) => {
    await page.goto("/dev/chat?state=design&scene=typing");
    await expect(page.locator("[data-typing-line]")).toHaveText(ONE);
    const dots = page
      .locator("[data-typing-line]")
      .locator("[aria-hidden] > span");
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
