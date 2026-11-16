import { describe, expect, test } from "bun:test";
import { reloadOnStaleChunk } from "./stale-chunk-reload";

const setup = () => {
  const storage = new Map<string, string>();
  const listeners: ((event: Event) => void)[] = [];
  let reloads = 0;
  let time = 100_000;
  reloadOnStaleChunk(
    {
      addEventListener: (_type, listener) => listeners.push(listener),
      location: {
        reload: () => {
          reloads += 1;
        },
      },
      sessionStorage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
      },
    },
    () => time
  );
  const fail = () => {
    const event = new Event("vite:preloadError", { cancelable: true });
    for (const listener of listeners) {
      listener(event);
    }
    return event;
  };
  return {
    fail,
    reloads: () => reloads,
    advance: (ms: number) => {
      time += ms;
    },
  };
};

describe("reloadOnStaleChunk", () => {
  test("reloads the window when a lazy chunk is gone", () => {
    const page = setup();
    expect(page.fail().defaultPrevented).toBe(true);
    expect(page.reloads()).toBe(1);
  });

  test("lets the error through when a reload just failed to fix it", () => {
    const page = setup();
    page.fail();
    page.advance(1000);
    expect(page.fail().defaultPrevented).toBe(false);
    expect(page.reloads()).toBe(1);
  });

  test("reloads again after a later rebuild", () => {
    const page = setup();
    page.fail();
    page.advance(60_000);
    page.fail();
    expect(page.reloads()).toBe(2);
  });
});
