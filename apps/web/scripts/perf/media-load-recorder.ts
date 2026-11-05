import type { Page } from "@playwright/test";

export interface PhaseRecord {
  readonly carded: Record<string, number>;
  readonly failed: Record<string, number>;
  readonly painted: Record<string, number>;
  readonly previewed?: Record<string, number>;
  readonly seen: Record<string, number>;
  readonly sources: Record<string, string>;
  readonly started: number;
}

interface Recorder {
  carded: Record<string, number>;
  failed: Record<string, number>;
  painted: Record<string, number>;
  prefix: string;
  previewed: Record<string, number>;
  seen: Record<string, number>;
  sources: Record<string, string>;
  started: number;
}

declare global {
  interface Window {
    __mediaLoad?: Recorder;
  }
}

/* Runs inside every page: tracks when each named image is on screen, painted, or shown as unavailable. */
const record = (prefix: string) => {
  const state: Recorder = {
    carded: {},
    sources: {},
    failed: {},
    painted: {},
    prefix,
    previewed: {},
    seen: {},
    started: performance.now(),
  };
  window.__mediaLoad = state;
  const pattern = new RegExp(`${prefix}[\\w.-]+`);
  const onScreen = (image: HTMLImageElement) => {
    const box = image.getBoundingClientRect();
    return box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;
  };
  const trackImages = (now: number, mounted: Set<string>) => {
    for (const image of document.querySelectorAll<HTMLImageElement>(
      `img[alt^="${prefix}"]`
    )) {
      mounted.add(image.alt);
      if (onScreen(image)) {
        state.seen[image.alt] ??= now;
      }
      const preview = image.parentElement?.querySelector<HTMLImageElement>(
        "img[data-image-preview]"
      );
      if (
        state.seen[image.alt] !== undefined &&
        preview?.complete === true &&
        preview.naturalWidth > 0
      ) {
        state.previewed[image.alt] ??= now;
      }
      const shown = image.complete && image.naturalWidth > 0;
      if (state.seen[image.alt] !== undefined && shown) {
        state.painted[image.alt] ??= now;
        state.sources[image.alt] ??= image.currentSrc;
        delete state.failed[image.alt];
      }
    }
  };
  const trackCards = (now: number, mounted: Set<string>) => {
    for (const card of document.querySelectorAll("[data-image-unavailable]")) {
      const name = pattern.exec(card.textContent ?? "")?.[0];
      if (name !== undefined && state.painted[name] === undefined) {
        mounted.add(name);
        state.seen[name] ??= now;
        state.failed[name] ??= now;
        state.carded[name] ??= now;
      }
    }
  };
  const forgetUnmounted = (mounted: Set<string>) => {
    for (const name of Object.keys(state.seen)) {
      if (!(mounted.has(name) || name in state.painted)) {
        delete state.seen[name];
        delete state.failed[name];
      }
    }
  };
  const tick = () => {
    const now = performance.now();
    const mounted = new Set<string>();
    trackImages(now, mounted);
    trackCards(now, mounted);
    forgetUnmounted(mounted);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

export const installRecorder = (page: Page, prefix: string) =>
  page.addInitScript(record, prefix);

export const startPhase = (page: Page) =>
  page.evaluate(() => {
    const state = window.__mediaLoad;
    if (state !== undefined) {
      state.carded = {};
      state.sources = {};
      state.failed = {};
      state.painted = {};
      state.previewed = {};
      state.seen = {};
      state.started = performance.now();
    }
  });

export const readPhase = (page: Page) =>
  page.evaluate((): PhaseRecord | null => {
    const state = window.__mediaLoad;
    return state === undefined
      ? null
      : {
          carded: { ...state.carded },
          sources: { ...state.sources },
          failed: { ...state.failed },
          painted: { ...state.painted },
          previewed: { ...state.previewed },
          seen: { ...state.seen },
          started: state.started,
        };
  });

export const settled = (phase: PhaseRecord) =>
  Object.keys(phase.seen).every((name) => phase.painted[name] !== undefined);
