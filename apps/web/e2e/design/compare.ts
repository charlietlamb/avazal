import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import type { SpecBox, SpecElement, SpecStyles } from "./artboards";
import { normalizeStyles, type RawStyles } from "./styles";

const BOX_TOLERANCE = 1;
export const OUTSIDE_TEXT_LIMIT = 0.005;
const PIXEL_THRESHOLD = 0.1;
const CHANNELS = 4;

export interface CapturedElement {
  readonly box: SpecBox;
  readonly key: string;
  readonly styles: RawStyles;
}

export interface BoxMismatch {
  readonly actual: SpecBox | null;
  readonly expected: SpecBox | null;
  readonly index: number;
  readonly key: string;
}

export interface StyleMismatch {
  readonly actual: string;
  readonly expected: string;
  readonly index: number;
  readonly key: string;
  readonly property: string;
}

export interface ElementReport {
  readonly boxMismatches: readonly BoxMismatch[];
  readonly extra: readonly { readonly key: string; readonly index: number }[];
  readonly styleMismatches: readonly StyleMismatch[];
}

const HUG_TOLERANCE = 4;

const HUG_KEYS: ReadonlySet<string> = new Set([
  "attachment",
  "compose-tab",
  "counter",
  "footer-hint",
  "home-tab",
  "pill",
  "row-actions",
  "row-chip",
  "send",
  "tab-chip",
  "tab-overflow",
  "thread-tab",
  "toast",
  "view-meta",
]);

const SEQUENCE_KEYS: ReadonlySet<string> = new Set([
  "footer-hint",
  "pill",
  "thread-tab",
]);

const tolerances = (key: string, index: number) => {
  if (!HUG_KEYS.has(key)) {
    return { x: BOX_TOLERANCE, width: BOX_TOLERANCE };
  }
  return {
    x: SEQUENCE_KEYS.has(key) ? HUG_TOLERANCE * (index + 1) : HUG_TOLERANCE,
    width: HUG_TOLERANCE,
  };
};

const withinTolerance = (element: SpecElement, actual: SpecBox): boolean => {
  const { box: expected, key, index } = element;
  const allowed = tolerances(key, index);
  return (
    Math.abs(expected.x - actual.x) <= allowed.x &&
    Math.abs(expected.y - actual.y) <= BOX_TOLERANCE &&
    Math.abs(expected.width - actual.width) <= allowed.width &&
    Math.abs(expected.height - actual.height) <= BOX_TOLERANCE
  );
};

const indexed = (
  captured: readonly CapturedElement[]
): Map<string, CapturedElement> => {
  const counts = new Map<string, number>();
  const byKey = new Map<string, CapturedElement>();
  for (const element of captured) {
    const index = counts.get(element.key) ?? 0;
    counts.set(element.key, index + 1);
    byKey.set(`${element.key}#${index}`, element);
  }
  return byKey;
};

const PAPER_ONLY_STYLES: ReadonlySet<string> = new Set(["footer.padding"]);

const HAIRLINE = /\b0\.5px\b/g;

const chromeBorder = (property: string, value: string) =>
  property === "borderWidth" ? value.replace(HAIRLINE, "1px") : value;

const compareStyles = (
  element: SpecElement,
  actual: SpecStyles
): StyleMismatch[] =>
  Object.entries(element.styles)
    .map(([property, expected]): [string, string] => [
      property,
      chromeBorder(property, expected),
    ])
    .filter(
      ([property]) => !PAPER_ONLY_STYLES.has(`${element.key}.${property}`)
    )
    .filter(([property, expected]) => actual[property] !== expected)
    .map(([property, expected]) => ({
      key: element.key,
      index: element.index,
      property,
      expected,
      actual: actual[property] ?? "(none)",
    }));

export const compareElements = (
  spec: readonly SpecElement[],
  captured: readonly CapturedElement[]
): ElementReport => {
  const byKey = indexed(captured);
  const boxMismatches: BoxMismatch[] = [];
  const styleMismatches: StyleMismatch[] = [];
  const seen = new Set<string>();
  for (const element of spec) {
    const id = `${element.key}#${element.index}`;
    seen.add(id);
    const actual = byKey.get(id);
    if (actual === undefined) {
      boxMismatches.push({
        key: element.key,
        index: element.index,
        expected: element.box,
        actual: null,
      });
      continue;
    }
    if (!withinTolerance(element, actual.box)) {
      boxMismatches.push({
        key: element.key,
        index: element.index,
        expected: element.box,
        actual: actual.box,
      });
    }
    styleMismatches.push(
      ...compareStyles(element, normalizeStyles(actual.styles))
    );
  }
  const extra = [...byKey.keys()]
    .filter((id) => !seen.has(id))
    .map((id) => {
      const [key = "", index = "0"] = id.split("#");
      return { key, index: Number(index) };
    });
  return { boxMismatches, styleMismatches, extra };
};

export interface PixelReport {
  readonly height: number;
  readonly insideDiff: number;
  readonly insidePixels: number;
  readonly insideRatio: number;
  readonly outsideDiff: number;
  readonly outsidePixels: number;
  readonly outsideRatio: number;
  readonly sizeMatches: boolean;
  readonly width: number;
}

const fitTo = (image: PNG, width: number, height: number): Uint8Array => {
  if (image.width === width && image.height === height) {
    return image.data;
  }
  const data = new Uint8Array(width * height * CHANNELS);
  const rows = Math.min(height, image.height);
  const rowBytes = Math.min(width, image.width) * CHANNELS;
  for (let row = 0; row < rows; row++) {
    const from = row * image.width * CHANNELS;
    data.set(
      image.data.subarray(from, from + rowBytes),
      row * width * CHANNELS
    );
  }
  return data;
};

const textMask = (
  rects: readonly SpecBox[],
  width: number,
  height: number,
  scale: number
): Uint8Array => {
  const mask = new Uint8Array(width * height);
  for (const rect of rects) {
    const left = Math.max(0, Math.floor(rect.x * scale));
    const top = Math.max(0, Math.floor(rect.y * scale));
    const right = Math.min(width, Math.ceil((rect.x + rect.width) * scale));
    const bottom = Math.min(height, Math.ceil((rect.y + rect.height) * scale));
    for (let y = top; y < bottom; y++) {
      mask.fill(1, y * width + left, y * width + right);
    }
  }
  return mask;
};

const invert = (mask: Uint8Array): Uint8Array =>
  mask.map((value) => (value === 0 ? 1 : 0));

const count = (mask: Uint8Array, value: number): number => {
  let total = 0;
  for (const entry of mask) {
    if (entry === value) {
      total++;
    }
  }
  return total;
};

export const comparePixels = (
  referencePng: Buffer,
  capturePng: Buffer,
  textRects: readonly SpecBox[],
  scale: number
): { readonly report: PixelReport; readonly diffPng: Buffer } => {
  const reference = PNG.sync.read(referencePng);
  const capture = PNG.sync.read(capturePng);
  const { width, height } = reference;
  const expected = reference.data;
  const actual = fitTo(capture, width, height);
  const mask = textMask(textRects, width, height, scale);
  const options = { includeAA: false, threshold: PIXEL_THRESHOLD };
  const diff = new PNG({ width, height });
  pixelmatch(expected, actual, diff.data, width, height, options);
  const outsideDiff = pixelmatch(expected, actual, null, width, height, {
    ...options,
    ignoreMask: mask,
  });
  const insideDiff = pixelmatch(expected, actual, null, width, height, {
    ...options,
    ignoreMask: invert(mask),
  });
  const insidePixels = count(mask, 1);
  const outsidePixels = width * height - insidePixels;
  return {
    report: {
      width,
      height,
      outsideDiff,
      outsidePixels,
      insideDiff,
      insidePixels,
      outsideRatio: outsidePixels === 0 ? 0 : outsideDiff / outsidePixels,
      insideRatio: insidePixels === 0 ? 0 : insideDiff / insidePixels,
      sizeMatches: capture.width === width && capture.height === height,
    },
    diffPng: PNG.sync.write(diff),
  };
};
