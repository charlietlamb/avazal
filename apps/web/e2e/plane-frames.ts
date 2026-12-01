import type { Page } from "@playwright/test";

interface PlaneFrame {
  readonly leaving: { readonly x: number; readonly opacity: number } | null;
  readonly left: number;
  readonly right: number;
}

export interface PlaneMotion {
  readonly duration: number;
  readonly frames: readonly PlaneFrame[];
  readonly leavingOnTop: boolean | null;
}

const LAYOUT_MOTION = [
  "layout-glide",
  "layout-edge",
  "pane-slide-in",
  "pane-slide-out",
  "pane-enter",
  "pane-exit",
  "fade-in",
  "fade-out",
];

const LEAVING = ["pane-slide-out", "pane-exit", "fade-out"];

export const FRAME_MS = 1000 / 60;
const MOTIONLESS_MS = 1000;

interface LayoutProbe {
  readonly animations: () => Animation[];
  readonly caught: Promise<void>;
  readonly end: () => number;
  readonly finish: () => void;
  readonly right: (box: Element | null) => number;
  readonly seek: (at: number) => void;
}

export type ProbeWindow = Window & { layoutProbe?: LayoutProbe };

const install = ([ids, motionless]: readonly [readonly string[], number]) => {
  let caught: Animation[] = [];
  const probe: LayoutProbe = {
    animations: () => caught,
    caught: new Promise<void>((resolve) => {
      const started = performance.now();
      const tick = () => {
        const running = document
          .getAnimations()
          .filter((animation) => ids.includes(animation.id));
        if (running.length === 0 && performance.now() - started < motionless) {
          requestAnimationFrame(tick);
          return;
        }
        for (const animation of running) {
          animation.pause();
        }
        caught = running;
        resolve();
      };
      requestAnimationFrame(tick);
    }),
    end: () =>
      Math.max(
        0,
        ...caught.map((animation) =>
          Number(animation.effect?.getComputedTiming().endTime ?? 0)
        )
      ),
    finish: () => {
      for (const animation of caught) {
        animation.finish();
      }
    },
    right: (box) => {
      if (box === null) {
        return 0;
      }
      let right = box.getBoundingClientRect().right;
      const radius = Number.parseFloat(
        getComputedStyle(box).borderTopRightRadius
      );
      for (const strip of [
        box.previousElementSibling,
        box.nextElementSibling,
      ]) {
        if (
          !(strip instanceof HTMLElement) ||
          strip.dataset.layoutAxis !== "x"
        ) {
          continue;
        }
        const inner = strip.firstElementChild?.getBoundingClientRect();
        if (inner === undefined) {
          continue;
        }
        right =
          strip.dataset.layoutEdge === "surface"
            ? Math.max(
                right,
                Math.min(inner.right, strip.getBoundingClientRect().right)
              )
            : Math.min(right, inner.left + radius);
      }
      return right;
    },
    seek: (at) => {
      for (const animation of caught) {
        animation.currentTime = at;
      }
    },
  };
  (window as ProbeWindow).layoutProbe = probe;
};

export const armLayoutProbe = (page: Page) =>
  page.evaluate(install, [LAYOUT_MOTION, MOTIONLESS_MS] as const);

export const layoutCaught = (page: Page) =>
  page.evaluate(() => (window as ProbeWindow).layoutProbe?.caught);

export const layoutEnd = (page: Page) =>
  page.evaluate(() => (window as ProbeWindow).layoutProbe?.end() ?? 0);

export const seekLayout = (page: Page, at: number) =>
  page.evaluate((time) => (window as ProbeWindow).layoutProbe?.seek(time), at);

export const finishLayout = (page: Page) =>
  page.evaluate(() => (window as ProbeWindow).layoutProbe?.finish());

export const layoutSettled = (page: Page) =>
  page.waitForFunction(
    (ids) =>
      !document.getAnimations().some((animation) => ids.includes(animation.id)),
    LAYOUT_MOTION
  );

const sample = ({
  frameMs,
  leavingIds,
}: {
  frameMs: number;
  leavingIds: string[];
}) => {
  const probe = (window as ProbeWindow).layoutProbe;
  if (probe === undefined) {
    throw new Error("no layout probe");
  }
  const main = document.querySelector(
    '[data-pane-card="main"] > [data-card-surface]'
  );
  const leaving = probe
    .animations()
    .find((animation) => leavingIds.includes(animation.id));
  const target = (leaving?.effect as KeyframeEffect | undefined)?.target;
  const read = () => ({
    left: main?.getBoundingClientRect().left ?? 0,
    right: probe.right(main),
    leaving:
      target instanceof HTMLElement
        ? {
            x: target.getBoundingClientRect().left,
            opacity: Number(getComputedStyle(target).opacity),
          }
        : null,
  });
  const duration = probe.end();
  const frames: unknown[] = [];
  const count = Math.ceil(duration / frameMs - 0.01);
  for (let frame = 0; frame <= count; frame++) {
    probe.seek(frame === count ? duration : frame * frameMs);
    frames.push(read());
  }
  const layer = target instanceof HTMLElement ? target.parentElement : null;
  const motion = {
    duration,
    frames,
    leavingOnTop:
      layer === null
        ? null
        : (Number.parseInt(getComputedStyle(layer).zIndex, 10) || 0) > 0,
  };
  probe.finish();
  return motion;
};

export const planeFrames = async (
  page: Page,
  act: () => Promise<unknown>
): Promise<PlaneMotion> => {
  await armLayoutProbe(page);
  await act();
  await layoutCaught(page);
  const motion = (await page.evaluate(sample, {
    frameMs: FRAME_MS,
    leavingIds: LEAVING,
  })) as PlaneMotion;
  await layoutSettled(page);
  return motion;
};

const meanLuma = async (page: Page, png: Buffer) =>
  await page.evaluate(async (data) => {
    const response = await fetch(`data:image/png;base64,${data}`);
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    context?.drawImage(bitmap, 0, 0);
    const pixels =
      context?.getImageData(0, 0, bitmap.width, bitmap.height).data ?? [];
    let total = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      total +=
        0.2126 * (pixels[index] ?? 0) +
        0.7152 * (pixels[index + 1] ?? 0) +
        0.0722 * (pixels[index + 2] ?? 0);
    }
    return total / (pixels.length / 4);
  }, png.toString("base64"));

export const cardLuma = async (
  page: Page,
  act: () => Promise<unknown>
): Promise<readonly number[]> => {
  const clip = await page.locator('[data-pane-card="main"]').boundingBox();
  if (clip === null) {
    throw new Error("no main card");
  }
  const shot = async () =>
    await meanLuma(page, await page.screenshot({ clip }));
  const lumas = [await shot()];
  await armLayoutProbe(page);
  await act();
  await layoutCaught(page);
  const end = await layoutEnd(page);
  for (let at = FRAME_MS; at < end; at += FRAME_MS) {
    await seekLayout(page, at);
    lumas.push(await shot());
  }
  await finishLayout(page);
  await layoutSettled(page);
  await page.waitForTimeout(200);
  lumas.push(await shot());
  return lumas;
};

const travelOf = (path: readonly number[]) =>
  Math.abs((path.at(-1) ?? 0) - (path[0] ?? 0));

export const edgeSteps = ({ frames }: PlaneMotion) => {
  const lefts = frames.map((frame) => frame.left);
  const rights = frames.map((frame) => frame.right);
  const path = travelOf(lefts) > travelOf(rights) ? lefts : rights;
  const travel = travelOf(path);
  const steps = path
    .slice(1)
    .map((at, index) => Math.abs(at - (path[index] ?? at)) / travel);
  return {
    travel,
    maxStep: Math.max(...steps),
    movingMs: (steps.findLastIndex((step) => step >= 0.01) + 1) * FRAME_MS,
  };
};

export const layoutPlayed = async (page: Page, act: () => Promise<void>) => {
  const seen = page.evaluate(
    (ids) =>
      new Promise<string[]>((resolve) => {
        const found = new Set<string>();
        const started = performance.now();
        const tick = () => {
          for (const animation of document.getAnimations()) {
            if (!ids.includes(animation.id)) {
              continue;
            }
            const target = (animation.effect as KeyframeEffect | null)?.target;
            const label =
              target instanceof HTMLElement
                ? (target.dataset.slot ??
                  target.closest<HTMLElement>("[data-pane-card]")?.dataset
                    .paneCard ??
                  "")
                : "";
            found.add(
              `${label} ${animation.id} ${animation.effect?.getTiming().duration}`
            );
          }
          if (performance.now() - started < 700) {
            requestAnimationFrame(tick);
            return;
          }
          resolve([...found]);
        };
        requestAnimationFrame(tick);
      }),
    LAYOUT_MOTION
  );
  await act();
  return seen;
};
