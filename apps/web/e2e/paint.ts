import { expect, type Page } from "@playwright/test";

const AVATAR_GUTTER_PX = 70;
const MIN_INK_RATIO = 0.003;
const MIN_VISIBLE_PX = 24;
const INK_DISTANCE = 60;

interface RowInk {
  readonly ink: number;
  readonly text: string;
}

const visibleRowInk = async (page: Page): Promise<readonly RowInk[]> => {
  const shot = await page.screenshot({ scale: "device" });
  return page.evaluate(
    async ({ distance, encoded, gutter, minHeight }) => {
      const blob = await (
        await fetch(`data:image/png;base64,${encoded}`)
      ).blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      if (context === null) {
        return [];
      }
      context.drawImage(bitmap, 0, 0);
      const scale = bitmap.width / window.innerWidth;
      const scroller = document
        .querySelector("article")
        ?.closest<HTMLElement>(".overflow-y-auto");
      if (scroller === null || scroller === undefined) {
        return [];
      }
      const view = scroller.getBoundingClientRect();
      const inkOf = (pixels: Uint8ClampedArray) => {
        const [red = 0, green = 0, blue = 0] = pixels;
        let inked = 0;
        for (let index = 0; index < pixels.length; index += 4) {
          const delta =
            Math.abs((pixels[index] ?? 0) - red) +
            Math.abs((pixels[index + 1] ?? 0) - green) +
            Math.abs((pixels[index + 2] ?? 0) - blue);
          inked += delta > distance ? 1 : 0;
        }
        return inked / (pixels.length / 4);
      };
      const measure = (row: Element) => {
        const box = row.getBoundingClientRect();
        const width = box.width - gutter;
        const top = Math.max(box.top, view.top);
        const height = Math.min(box.bottom, view.bottom) - top;
        const pixels = context.getImageData(
          Math.round((box.left + gutter) * scale),
          Math.round(top * scale),
          Math.round(width * scale),
          Math.round(height * scale)
        ).data;
        return {
          ink: inkOf(pixels),
          text: (row.textContent ?? "").slice(0, 60),
        };
      };
      const visible = [...scroller.querySelectorAll("article")].filter(
        (row) => {
          const box = row.getBoundingClientRect();
          const height =
            Math.min(box.bottom, view.bottom) - Math.max(box.top, view.top);
          return (
            height >= minHeight &&
            box.width > gutter &&
            row.closest("[data-skeleton]") === null
          );
        }
      );
      const headed = visible.filter(
        (row) => row.getBoundingClientRect().top >= view.top
      );
      return (headed.length > 0 ? headed : visible).map(measure);
    },
    {
      distance: INK_DISTANCE,
      encoded: shot.toString("base64"),
      gutter: AVATAR_GUTTER_PX,
      minHeight: MIN_VISIBLE_PX,
    }
  );
};

export const expectRowsPainted = async (page: Page) => {
  const rows = await visibleRowInk(page);
  expect(rows.length, "visible message rows").toBeGreaterThan(0);
  const blank = rows.filter((row) => row.ink < MIN_INK_RATIO);
  expect(blank, "message rows that did not paint").toEqual([]);
};
