export interface FrameSize {
  readonly height: number;
  readonly layoutWidth: number;
  readonly naturalWidth: number;
  readonly zoom: number;
}

const LINE_HEIGHT = 22;
const CHARACTER_WIDTH = 7.4;
const ESTIMATE_WIDTH = 640;
const MIN_ESTIMATE = 3 * LINE_HEIGHT;
const MAX_ESTIMATE = 1200;
const MAX_CACHED = 500;
const MIN_FIT_ZOOM = 0.75;

const sizes = new Map<string, FrameSize>();

const sizeKey = (version: string, width: number) =>
  `${version}@${Math.round(width)}`;

export const cachedFrameSize = (version: string, width: number) =>
  sizes.get(sizeKey(version, width)) ?? null;

export const rememberFrameSize = (
  version: string,
  width: number,
  size: FrameSize
) => {
  const key = sizeKey(version, width);
  sizes.delete(key);
  sizes.set(key, size);
  if (sizes.size > MAX_CACHED) {
    const oldest = sizes.keys().next().value;
    if (oldest !== undefined) {
      sizes.delete(oldest);
    }
  }
};

export const estimateBodyHeight = (text: string, width = ESTIMATE_WIDTH) => {
  const perLine = Math.max(1, Math.floor(width / CHARACTER_WIDTH));
  const lines = text
    .split("\n")
    .reduce(
      (total, line) => total + Math.max(1, Math.ceil(line.length / perLine)),
      0
    );
  return Math.min(Math.max(lines * LINE_HEIGHT, MIN_ESTIMATE), MAX_ESTIMATE);
};

export const framedWidth = (
  available: number,
  naturalWidth: number,
  minWidth: number,
  padding: number
) => Math.min(available - padding * 2, Math.max(minWidth, naturalWidth));

export const frameLayout = (
  naturalWidth: number,
  frameWidth: number,
  minLayout: number
) => {
  if (frameWidth <= 0) {
    return { layoutWidth: frameWidth, zoom: 1 };
  }
  const layoutWidth = Math.min(
    Math.max(frameWidth, minLayout, naturalWidth),
    frameWidth / MIN_FIT_ZOOM
  );
  return { layoutWidth, zoom: frameWidth / layoutWidth };
};
