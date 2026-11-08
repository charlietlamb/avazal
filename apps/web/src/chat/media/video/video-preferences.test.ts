import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  DEFAULT_VIDEO_PREFERENCES,
  readVideoPreferences,
  saveVideoPreferences,
} from "@/chat/media/video/video-preferences";

const KEY = "avazal:video-player";
const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
let values: Map<string, string>;
beforeEach(() => {
  values = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
});
afterEach(() => {
  if (original) {
    Object.defineProperty(globalThis, "localStorage", original);
  } else {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});

const readStored = (raw: string | null) => {
  if (raw === null) {
    values.delete(KEY);
  } else {
    values.set(KEY, raw);
  }
  return readVideoPreferences();
};

describe("video preferences", () => {
  test("restores what was saved", () => {
    saveVideoPreferences({ muted: true, rate: 1.5, volume: 0.4 });
    expect(values.get(KEY)).toBe('{"muted":true,"rate":1.5,"volume":0.4}');
    expect(readVideoPreferences()).toEqual({
      muted: true,
      rate: 1.5,
      volume: 0.4,
    });
  });

  test("falls back field by field on junk", () => {
    expect([
      readStored(null),
      readStored("not json"),
      readStored("[]"),
      readStored('{"muted":"yes","rate":3,"volume":2}'),
      readStored('{"rate":0.5}'),
    ]).toEqual([
      DEFAULT_VIDEO_PREFERENCES,
      DEFAULT_VIDEO_PREFERENCES,
      DEFAULT_VIDEO_PREFERENCES,
      DEFAULT_VIDEO_PREFERENCES,
      { ...DEFAULT_VIDEO_PREFERENCES, rate: 0.5 },
    ]);
  });

  test("blocked storage reads defaults and drops the write", () => {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get: () => {
        throw new Error("blocked");
      },
    });
    expect(readVideoPreferences()).toEqual(DEFAULT_VIDEO_PREFERENCES);
    expect(() => saveVideoPreferences(DEFAULT_VIDEO_PREFERENCES)).not.toThrow();
  });
});
