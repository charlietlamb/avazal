import { expect, type Page } from "@playwright/test";

export const BACKGROUNDS = [
  "dark-busy",
  "neon",
  "bright-sky",
  "near-white",
  "split",
  "mid-grey",
  "light-snow",
] as const;

export type Theme = "light" | "dark";

const BLOCK = 8;

export const backgroundFixture = (name: string) =>
  new URL(`./fixtures/new-tab-backgrounds/${name}.jpg`, import.meta.url)
    .pathname;

export const openNewTab = async (page: Page, theme?: Theme) => {
  if (theme !== undefined) {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
  }
  await page.goto("/w");
  await page.evaluate(() =>
    localStorage.setItem(
      "avazal:tabs:v1",
      JSON.stringify([{ id: "calendar", kind: "section" }])
    )
  );
  await page.goto("/w/calendar");
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-desktop", "")
  );
  const tab = page.locator('[data-tab-id="calendar"]');
  await tab.hover();
  await tab.locator("[data-tab-close]").click();
  await expect(page.locator('[data-design="new-tab"]')).toBeVisible();
};

export const uploadBackground = async (page: Page, path: string) => {
  await page.getByLabel("Upload background").setInputFiles(path);
  await expect(
    page.locator('[data-design="new-tab-backdrop"] img')
  ).toBeVisible();
  await expect(page.locator('[data-design="new-tab-content"]')).toHaveAttribute(
    "data-photo"
  );
  await page.waitForTimeout(300);
};

export interface Contrast {
  readonly mean: number;
  readonly worst: number;
}

export const greetingContrast = async (page: Page): Promise<Contrast> => {
  const greeting = page.locator('[data-design="new-tab-greeting"]');
  const { box, ink } = await greeting.evaluate((element: HTMLElement) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const { x, y, width, height } = range.getBoundingClientRect();
    const color = getComputedStyle(element).color;
    element.style.setProperty("color", "transparent");
    element.style.setProperty("text-shadow", "none");
    return { box: { height, width, x, y }, ink: color };
  });
  const shot = await page.screenshot({ clip: box });
  await greeting.evaluate((element: HTMLElement) => {
    element.style.removeProperty("color");
    element.style.removeProperty("text-shadow");
  });
  const { pixels, text, width } = await page.evaluate(
    async ({ base64, color }) => {
      const probe = new OffscreenCanvas(1, 1).getContext("2d");
      if (probe === null) {
        throw new Error("No canvas");
      }
      probe.fillStyle = color;
      probe.fillRect(0, 0, 1, 1);
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: "image/png" })
      );
      const context = new OffscreenCanvas(
        bitmap.width,
        bitmap.height
      ).getContext("2d");
      context?.drawImage(bitmap, 0, 0);
      const image = context?.getImageData(0, 0, bitmap.width, bitmap.height);
      return {
        pixels: [...(image?.data ?? [])],
        text: [...probe.getImageData(0, 0, 1, 1).data],
        width: bitmap.width,
      };
    },
    { base64: shot.toString("base64"), color: ink }
  );
  return contrastOf(pixels, width, text);
};

const linear = (channel: number) => {
  const value = channel / 255;
  return value <= 0.040_45 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

const luminanceAt = (data: readonly number[], i: number) =>
  0.2126 * linear(data[i] ?? 0) +
  0.7152 * linear(data[i + 1] ?? 0) +
  0.0722 * linear(data[i + 2] ?? 0);

const ratio = (a: number, b: number) =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

const blockMean = (
  lum: readonly number[],
  width: number,
  left: number,
  top: number
) => {
  let sum = 0;
  for (let y = top; y < top + BLOCK; y++) {
    for (let x = left; x < left + BLOCK; x++) {
      sum += lum[y * width + x] ?? 0;
    }
  }
  return sum / (BLOCK * BLOCK);
};

const contrastOf = (
  pixels: readonly number[],
  width: number,
  text: readonly number[]
): Contrast => {
  const ink = luminanceAt(text, 0);
  const lum = Array.from({ length: pixels.length / 4 }, (_, i) =>
    luminanceAt(pixels, i * 4)
  );
  const height = lum.length / width;
  let worst = Number.POSITIVE_INFINITY;
  for (let top = 0; top + BLOCK <= height; top += BLOCK) {
    for (let left = 0; left + BLOCK <= width; left += BLOCK) {
      worst = Math.min(worst, ratio(ink, blockMean(lum, width, left, top)));
    }
  }
  const mean = lum.reduce((sum, value) => sum + value, 0) / lum.length;
  return { mean: ratio(ink, mean), worst };
};
