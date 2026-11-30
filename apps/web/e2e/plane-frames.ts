import { expect, type Page } from "@playwright/test";

interface PlaneFrame {
  readonly leaving: { readonly x: number; readonly opacity: number } | null;
  readonly left: number;
  readonly old: number;
  readonly right: number;
}

export interface PlaneMotion {
  readonly duration: number;
  readonly frames: readonly PlaneFrame[];
  readonly leavingOnTop: boolean | null;
}

const FRAME_MS = 1000 / 60;

const sample = (frameMs: number) => {
  const html = document.documentElement;
  const style = (pseudo: string) => getComputedStyle(html, pseudo);
  const x = (pseudo: string) => new DOMMatrix(style(pseudo).transform).e;
  const z = (pseudo: string) => Number.parseInt(style(pseudo).zIndex, 10) || 0;
  const main = "::view-transition-group(pane-main)";
  const cards = () =>
    Array.from(
      document.querySelectorAll<HTMLElement>("[data-pane-card]"),
      (card) => card.dataset.paneCard
    );
  const leavingAt = (id: string) => ({
    x:
      x(`::view-transition-group(pane-${id})`) +
      x(`::view-transition-old(pane-${id})`),
    opacity: Number(style(`::view-transition-old(pane-${id})`).opacity),
  });
  const read = (leaving: string | undefined) => {
    const left = x(main);
    return {
      left,
      right: left + Number.parseFloat(style(main).width),
      old: Number(style("::view-transition-old(pane-main)").opacity),
      leaving: leaving === undefined ? null : leavingAt(leaving),
    };
  };
  const seek = (leaving: string | undefined) => {
    const animations = document
      .getAnimations()
      .filter((animation) =>
        (animation.effect as KeyframeEffect | null)?.pseudoElement?.startsWith(
          "::view-transition"
        )
      );
    const duration = Math.max(
      ...animations.map((animation) =>
        Number(animation.effect?.getComputedTiming().endTime ?? 0)
      )
    );
    const frames: unknown[] = [];
    const count = Math.ceil(duration / frameMs - 0.01);
    for (let frame = 0; frame <= count; frame++) {
      const at = frame === count ? duration : frame * frameMs;
      for (const animation of animations) {
        animation.pause();
        animation.currentTime = at;
      }
      frames.push(read(leaving));
    }
    return {
      duration,
      frames,
      leavingOnTop:
        leaving === undefined
          ? null
          : z(`::view-transition-group(pane-${leaving})`) > z(main),
    };
  };
  const start = document.startViewTransition.bind(document);
  document.startViewTransition = ((update: () => void) => {
    document.startViewTransition = start;
    const before = cards();
    const transition = start(update);
    transition.ready.then(() => {
      const after = cards();
      const motion = seek(before.find((id) => !after.includes(id)));
      html.dataset.planeFrames = JSON.stringify(motion);
      transition.skipTransition();
    });
    return transition;
  }) as typeof document.startViewTransition;
};

export const planeFrames = async (
  page: Page,
  act: () => Promise<unknown>
): Promise<PlaneMotion> => {
  await page.evaluate(sample, FRAME_MS);
  await act();
  const sampled = page.locator("html[data-plane-frames]");
  await expect(sampled).toHaveCount(1);
  const motion = JSON.parse(
    (await sampled.getAttribute("data-plane-frames")) ?? "{}"
  ) as PlaneMotion;
  await page.evaluate(
    () => delete document.documentElement.dataset.planeFrames
  );
  await expect(page.locator("html[data-layout-motion]")).toHaveCount(0);
  return motion;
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
