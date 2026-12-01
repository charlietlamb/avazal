import type { Page } from "@playwright/test";

export interface Box {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

export type Boxes = Record<string, Box>;

export interface Tracked {
  readonly key: string;
  readonly selector: string;
  readonly within?: string;
}

const FRAME_LIMIT = 1000;

type Frame = Record<string, readonly [number, number]>;

interface FrameWindow {
  __frames?: Frame[];
  __framesOn?: boolean;
}

export const holdRequests = async (page: Page, url: RegExp) => {
  let release: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(url, async (route) => {
    await opened;
    await route.continue();
  });
  return release;
};

export const boxesOf = (page: Page, tracked: readonly Tracked[]) =>
  page.evaluate((entries) => {
    const boxes: Record<string, Box> = {};
    for (const { key, selector } of entries) {
      document.querySelectorAll(selector).forEach((element, index) => {
        const rect = element.getBoundingClientRect();
        boxes[`${key}#${index}`] = {
          x: Math.round(rect.x * 10) / 10,
          y: Math.round(rect.y * 10) / 10,
          width: Math.round(rect.width * 10) / 10,
          height: Math.round(rect.height * 10) / 10,
        };
      });
    }
    return boxes;
  }, tracked);

export const startFrames = (page: Page, tracked: readonly Tracked[]) =>
  page.evaluate(
    ([entries, FRAME_LIMIT_MS]) => {
      const store = window as FrameWindow;
      store.__frames = [];
      store.__framesOn = true;
      const started = performance.now();
      const tick = () => {
        if (!store.__framesOn || performance.now() - started > FRAME_LIMIT_MS) {
          return;
        }
        const frame: Frame = {};
        for (const { key, selector, within } of entries) {
          document.querySelectorAll(selector).forEach((element, index) => {
            const id = element.getAttribute("data-message") ?? String(index);
            const rect = element.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0) {
              return;
            }
            const origin =
              within === undefined
                ? 0
                : (element.closest(within)?.getBoundingClientRect().top ?? 0);
            frame[`${key}:${id}`] = [
              Math.round((rect.top - origin) * 10) / 10,
              Math.round(rect.height * 10) / 10,
            ];
          });
        }
        store.__frames?.push(frame);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    [tracked, FRAME_LIMIT] as const
  );

export const stopFrames = (page: Page): Promise<Frame[]> =>
  page.evaluate(() => {
    const store = window as FrameWindow;
    store.__framesOn = false;
    return store.__frames ?? [];
  });

export interface Movement {
  readonly key: string;
  readonly values: readonly string[];
}

const changesOf = (frames: readonly Frame[], key: string) => {
  const values: string[] = [];
  for (const frame of frames) {
    const value = frame[key];
    if (value === undefined) {
      continue;
    }
    const label = `top=${value[0]} height=${value[1]}`;
    if (values.at(-1) !== label) {
      values.push(label);
    }
  }
  return values;
};

export const movementsAfterAppearing = (
  frames: readonly Frame[],
  allowedChanges: (key: string) => number = () => 0
): Movement[] => {
  const keys = new Set(frames.flatMap((frame) => Object.keys(frame)));
  return [...keys]
    .map((key) => ({ key, values: changesOf(frames, key) }))
    .filter(({ key, values }) => values.length - 1 > allowedChanges(key));
};

export const changeFrames = (frames: readonly Frame[], key: string) => {
  const indexes: number[] = [];
  let previous: string | undefined;
  frames.forEach((frame, index) => {
    const value = frame[key];
    const label = value === undefined ? undefined : value.join(",");
    if (previous !== undefined && label !== undefined && label !== previous) {
      indexes.push(index);
    }
    if (label !== undefined) {
      previous = label;
    }
  });
  return indexes;
};
