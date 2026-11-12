import { describe, expect, test } from "bun:test";
import { PNG } from "pngjs";
import { renderPicture } from "./render-picture";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

describe("renderPicture", () => {
  test("paints the same picture for the same code", () => {
    expect(renderPicture("0123456789ab")).toEqual(
      renderPicture("0123456789ab")
    );
  });

  test("paints a different picture for a different code", () => {
    expect(renderPicture("0123456789ab")).not.toEqual(
      renderPicture("0123456789ac")
    );
  });

  test("paints an opaque square PNG of at least 256px", () => {
    const bytes = renderPicture("k7m2q9t4w8xz");
    expect([...bytes.subarray(0, 4)]).toEqual(PNG_SIGNATURE);
    const png = PNG.sync.read(Buffer.from(bytes));
    expect(png.width).toBe(png.height);
    expect(png.width).toBeGreaterThanOrEqual(256);
    expect(
      png.data.every((value, index) => index % 4 !== 3 || value === 255)
    ).toBe(true);
  });
});
