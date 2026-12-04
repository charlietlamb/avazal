import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

export interface PixelDiff {
  readonly image: Buffer;
  readonly ratio: number;
}

export const pixelDiff = (reference: Buffer, actual: Buffer): PixelDiff => {
  const left = PNG.sync.read(reference);
  const right = PNG.sync.read(actual);
  const { width, height } = left;
  const diff = new PNG({ width, height });
  const changed = pixelmatch(left.data, right.data, diff.data, width, height, {
    threshold: 0,
  });
  return { image: PNG.sync.write(diff), ratio: changed / (width * height) };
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
