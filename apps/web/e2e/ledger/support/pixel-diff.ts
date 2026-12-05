import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

export interface PixelDiff {
  readonly exact: number;
  readonly image: Buffer;
  readonly ratio: number;
}

export interface Region {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

const PERCEPTIBLE = 0.02;

export const pixelDiff = (
  reference: Buffer,
  actual: Buffer,
  ignore?: Region
): PixelDiff => {
  const left = PNG.sync.read(reference);
  const right = PNG.sync.read(actual);
  const { width, height } = left;
  if (ignore) {
    PNG.bitblt(
      left,
      right,
      ignore.x,
      ignore.y,
      ignore.width,
      ignore.height,
      ignore.x,
      ignore.y
    );
  }
  const area = width * height;
  const diff = new PNG({ width, height });
  const changed = pixelmatch(left.data, right.data, diff.data, width, height, {
    threshold: PERCEPTIBLE,
  });
  const exact = pixelmatch(left.data, right.data, null, width, height, {
    threshold: 0,
  });
  return {
    exact: exact / area,
    image: PNG.sync.write(diff),
    ratio: changed / area,
  };
};

export const sideBySide = (reference: Buffer, actual: Buffer): Buffer => {
  const left = PNG.sync.read(reference);
  const right = PNG.sync.read(actual);
  const gap = 16;
  const out = new PNG({
    width: left.width + right.width + gap,
    height: Math.max(left.height, right.height),
  });
  PNG.bitblt(left, out, 0, 0, left.width, left.height, 0, 0);
  PNG.bitblt(right, out, 0, 0, right.width, right.height, left.width + gap, 0);
  return PNG.sync.write(out);
};
