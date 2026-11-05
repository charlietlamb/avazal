import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import {
  openDeviceCache,
  wipeDeviceCache,
} from "@/data/device-cache/open-device-cache";
import { STREAMED } from "@/data/policy";

const stored = new Map<string, unknown>();

const settled = <T>(value: () => T) => {
  const request: {
    onerror?: () => void;
    onsuccess?: () => void;
    result?: T;
  } = {};
  queueMicrotask(() => {
    request.result = value();
    request.onsuccess?.();
  });
  return request;
};

const entries = {
  clear: () => settled(() => stored.clear()),
  get: (key: string) => settled(() => stored.get(key)),
  put: (value: unknown, key: string) => settled(() => stored.set(key, value)),
};

const fakeIndexedDb = {
  open: () => {
    const request: {
      onsuccess?: () => void;
      onupgradeneeded?: () => void;
      result?: unknown;
    } = {
      result: {
        createObjectStore: () => entries,
        transaction: () => ({ objectStore: () => entries }),
      },
    };
    queueMicrotask(() => request.onsuccess?.());
    return request;
  },
};

const page = Object.assign(new EventTarget(), {
  visibilityState: "visible" as DocumentVisibilityState,
});

const hide = () => {
  page.visibilityState = "hidden";
  page.dispatchEvent(new Event("visibilitychange"));
  page.visibilityState = "visible";
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

const until = async (done: () => boolean) => {
  for (let tries = 0; tries < 50 && !done(); tries += 1) {
    await tick();
  }
};

const globals = globalThis as Record<string, unknown>;
const saved = {
  document: globals.document,
  indexedDB: globals.indexedDB,
  window: globals.window,
};

beforeAll(() => {
  globals.indexedDB = fakeIndexedDb;
  globals.document = page;
  globals.window = { clearTimeout, setTimeout };
});

afterAll(() => {
  Object.assign(globals, saved);
});

describe("wipeDeviceCache", () => {
  test("stops saving the signed-out user's cache", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryDefaults(["chat"], STREAMED);
    await openDeviceCache(queryClient, "u1");
    await until(() => stored.has("key"));

    queryClient.setQueryData(["chat", "sidebar"], { rows: 1 });
    hide();
    await until(() => stored.has("cache:u1"));
    expect(stored.has("cache:u1")).toBe(true);

    queryClient.setQueryData(["chat", "sidebar"], { rows: 2 });
    hide();
    await wipeDeviceCache();
    queryClient.setQueryData(["chat", "sidebar"], { rows: 3 });
    hide();
    await tick();
    await tick();

    expect([...stored.keys()]).toEqual([]);
  });
});
