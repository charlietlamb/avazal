import type { Page } from "@playwright/test";
import type { Director, Target } from "./director";

export type Step = (director: Director) => Promise<unknown>;

export interface Storyboard {
  readonly name: string;
  readonly prepare?: (page: Page) => Promise<unknown>;
  readonly steps: readonly Step[];
  readonly summary: string;
  readonly title: string;
}

const BEAT_MS = 650;

export const caption =
  (title: string, detail?: string): Step =>
  (director) =>
    director.caption(title, detail);

export const uncaption: Step = (director) => director.caption(null);

export const hold =
  (ms: number): Step =>
  (director) =>
    director.hold(ms);

export const click =
  (target: Target, after = BEAT_MS): Step =>
  async (director) => {
    await director.click(target);
    await director.hold(after);
  };

export const hover =
  (target: Target, after = BEAT_MS): Step =>
  async (director) => {
    await director.moveTo(target);
    await director.hold(after);
  };

export const type =
  (text: string, after = BEAT_MS): Step =>
  async (director) => {
    await director.type(text);
    await director.hold(after);
  };

export const press =
  (key: string, after = BEAT_MS): Step =>
  async (director) => {
    await director.press(key);
    await director.hold(after);
  };

export const waitFor =
  (target: Target, after = 0, timeout?: number): Step =>
  async (director) => {
    await director.settle(target, timeout);
    await director.hold(after);
  };

export const fireAndAwait =
  (preset: string, changes: Target, after = 0): Step =>
  async (director) => {
    await director.untilChanged(changes, () =>
      director.fire({ kind: "preset", preset })
    );
    await director.hold(after);
  };

export const settle: Step = (director) => director.quiet();
