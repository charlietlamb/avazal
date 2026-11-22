import type { Page } from "@playwright/test";

export interface Point {
  readonly x: number;
  readonly y: number;
}

const FRAME_MS = 1000 / 60;

const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

const MODULUS = 2_147_483_647;
const MULTIPLIER = 48_271;
const PAUSES_AFTER = /[\s,.!?]/;

export const seeded = (seed: string) => {
  let state =
    [...seed].reduce(
      (hash, char) => (hash * 31 + (char.codePointAt(0) ?? 0)) % MODULUS,
      7
    ) || 1;
  return () => {
    state = (state * MULTIPLIER) % MODULUS;
    return state / MODULUS;
  };
};

const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

export const glide = async (
  page: Page,
  from: Point,
  to: Point,
  random: () => number
) => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 2) {
    return;
  }
  const duration = clamp(320 + distance * 0.42, 420, 1050);
  const bend = Math.min(distance * 0.1, 70) * (random() < 0.5 ? -1 : 1);
  const control = {
    x: from.x + dx / 2 - (dy / distance) * bend,
    y: from.y + dy / 2 + (dx / distance) * bend,
  };
  const started = performance.now();
  for (;;) {
    const t = Math.min(1, (performance.now() - started) / duration);
    const e = easeInOut(t);
    const x =
      (1 - e) ** 2 * from.x + 2 * (1 - e) * e * control.x + e * e * to.x;
    const y =
      (1 - e) ** 2 * from.y + 2 * (1 - e) * e * control.y + e * e * to.y;
    await page.mouse.move(x, y);
    if (t === 1) {
      return;
    }
    await sleep(FRAME_MS - ((performance.now() - started) % FRAME_MS));
  }
};

export const keystrokeDelay = (char: string, random: () => number) => {
  const base = 48 + random() * 46;
  return PAUSES_AFTER.test(char) ? base + 60 : base;
};
