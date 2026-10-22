import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import {
  type Artboard,
  readArtboards,
  readSpec,
  referencePath,
  type SpecBox,
} from "../design/artboards";
import {
  type CapturedElement,
  compareElements,
  comparePixels,
  OUTSIDE_TEXT_LIMIT,
  type PixelReport,
} from "../design/compare";
import {
  type ArtboardResult,
  PER_ARTBOARD_DIR,
  RESULTS_DIR,
} from "../design/results";

const SCALE = 2;
const SETTLE_MS = 250;
const STABLE_POLL_MS = 150;
const STABLE_TIMEOUT_MS = 5000;

const FREEZE_MOTION = `
[data-sonner-toaster][data-x-position="right"] {
  display: none !important;
}
*, *::before, *::after {
  animation-duration: 0s !important;
  animation-delay: 0s !important;
  animation-iteration-count: 1 !important;
  transition-duration: 0s !important;
  transition-delay: 0s !important;
  scrollbar-width: none !important;
}
`;
const HIDE_CARET =
  "*, *::before, *::after { caret-color: transparent !important; }";

interface PageCapture {
  readonly dark: boolean;
  readonly elements: CapturedElement[];
  readonly textRects: SpecBox[];
}

const capturePage = (page: Page): Promise<PageCapture> =>
  page.evaluate(() => {
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const toBox = (rect: DOMRect) => ({
      x: Math.round((rect.x + scrollX) * 100) / 100,
      y: Math.round((rect.y + scrollY) * 100) / 100,
      width: Math.round(rect.width * 100) / 100,
      height: Math.round(rect.height * 100) / 100,
    });
    const sides = ["Top", "Right", "Bottom", "Left"];
    const corners = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"];
    const elements = [
      ...document.querySelectorAll<HTMLElement>("[data-design]"),
    ]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          return false;
        }
        if (getComputedStyle(element).visibility === "hidden") {
          return false;
        }
        for (
          let current: HTMLElement | null = element;
          current !== null;
          current = current.parentElement
        ) {
          if (Number(getComputedStyle(current).opacity) === 0) {
            return false;
          }
        }
        return true;
      })
      .map((element) => {
        const computed = getComputedStyle(element);
        const read = (property: string): string =>
          computed.getPropertyValue(
            property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
          );
        const styles: Record<string, string> = {
          color: computed.color,
          backgroundColor: computed.backgroundColor,
          fontSize: computed.fontSize,
          fontWeight: computed.fontWeight,
          lineHeight: computed.lineHeight,
        };
        for (const side of sides) {
          styles[`padding${side}`] = read(`padding${side}`);
          styles[`border${side}Width`] = read(`border${side}Width`);
          styles[`border${side}Color`] = read(`border${side}Color`);
          styles[`border${side}Style`] = read(`border${side}Style`);
        }
        for (const corner of corners) {
          styles[`border${corner}Radius`] = read(`border${corner}Radius`);
        }
        return {
          key: element.dataset.design ?? "",
          box: toBox(element.getBoundingClientRect()),
          styles,
        };
      });
    const textRects: { x: number; y: number; width: number; height: number }[] =
      [];
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT
    );
    const range = document.createRange();
    for (
      let node = walker.nextNode();
      node !== null;
      node = walker.nextNode()
    ) {
      if ((node.textContent ?? "").trim().length === 0) {
        continue;
      }
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        if (rect.width > 0 && rect.height > 0) {
          textRects.push(toBox(rect));
        }
      }
    }
    for (const input of document.querySelectorAll<HTMLInputElement>("input")) {
      if (input.value.length > 0 || input.placeholder.length > 0) {
        textRects.push(toBox(input.getBoundingClientRect()));
      }
    }
    return {
      dark: document.documentElement.classList.contains("dark"),
      elements,
      textRects,
    };
  });

const layoutSignature = (page: Page): Promise<string> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-design]")]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return `${element.dataset.design}:${rect.x},${rect.y},${rect.width},${rect.height}`;
      })
      .join("|")
  );

const waitForStableLayout = async (page: Page): Promise<void> => {
  const deadline = Date.now() + STABLE_TIMEOUT_MS;
  let previous = await layoutSignature(page);
  while (Date.now() < deadline) {
    await page.waitForTimeout(STABLE_POLL_MS);
    const current = await layoutSignature(page);
    if (current === previous) {
      return;
    }
    previous = current;
  }
};

const prepare = async (page: Page, board: Artboard): Promise<void> => {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem("theme", "dark");
    } catch {
      return;
    }
  });
  await page.goto(board.url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.addStyleTag({
    content: board.caret ? FREEZE_MOTION : `${FREEZE_MOTION}${HIDE_CARET}`,
  });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(SETTLE_MS);
  await waitForStableLayout(page);
};

const writeResult = (result: ArtboardResult): void => {
  mkdirSync(PER_ARTBOARD_DIR, { recursive: true });
  writeFileSync(
    `${PER_ARTBOARD_DIR}${result.slug}.json`,
    `${JSON.stringify(result, null, 2)}\n`
  );
};

const boards = readArtboards();

test.describe("design parity", () => {
  for (const board of boards) {
    if (board.skipped) {
      test.skip(`${board.slug} (${board.reason ?? "skipped"})`, () =>
        undefined);
      continue;
    }
    test(board.slug, async ({ page }) => {
      const spec = readSpec(board.slug);
      await prepare(page, board);
      const capturePath = `${RESULTS_DIR}${board.slug}.png`;
      const capturePng = await page.screenshot({
        path: capturePath,
        fullPage: true,
        animations: "disabled",
        caret: board.caret ? "initial" : "hide",
      });
      const capture = await capturePage(page);
      const elements = compareElements(spec.elements, capture.elements);
      let pixels: PixelReport | null = null;
      if (existsSync(referencePath(board.slug))) {
        const { report, diffPng } = comparePixels(
          readFileSync(referencePath(board.slug)),
          capturePng,
          capture.textRects,
          SCALE
        );
        writeFileSync(`${RESULTS_DIR}${board.slug}.diff.png`, diffPng);
        pixels = report;
      }
      const passed =
        capture.dark &&
        pixels !== null &&
        pixels.outsideRatio <= OUTSIDE_TEXT_LIMIT &&
        elements.boxMismatches.length === 0 &&
        elements.styleMismatches.length === 0;
      writeResult({
        slug: board.slug,
        name: board.name,
        url: board.url,
        status: passed ? "pass" : "fail",
        ...(capture.elements.length === 0
          ? { reason: "The app rendered no data-design elements" }
          : {}),
        dark: capture.dark,
        pixels,
        boxMismatches: elements.boxMismatches,
        styleMismatches: elements.styleMismatches,
        extra: elements.extra,
      });
      expect.soft(capture.dark, "dark theme applied").toBe(true);
      expect.soft(pixels, "reference image exists").not.toBeNull();
      expect
        .soft(pixels?.outsideRatio ?? 1, "pixels outside text that differ")
        .toBeLessThanOrEqual(OUTSIDE_TEXT_LIMIT);
      expect.soft(elements.boxMismatches.length, "box mismatches").toBe(0);
      expect.soft(elements.styleMismatches.length, "style mismatches").toBe(0);
    });
  }
});
