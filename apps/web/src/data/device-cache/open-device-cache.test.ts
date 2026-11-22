import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import {
  openDeviceCache,
  wipeDeviceCache,
} from "@/data/device-cache/open-device-cache";
import { restoreDeviceCache } from "@/data/device-cache/persist";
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
  delete: (key: string) => settled(() => stored.delete(key)),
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

describe("per-query entries", () => {
  const SIDEBAR = ["chat", "sidebar"];
  const MESSAGES = ["chat", "messages", "c1"];
  const entryKeys = () =>
    [...stored.keys()].filter((key) => key.startsWith("cache:u2:"));

  test("restore each query, drop removed ones, and refuse swapped entries", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryDefaults(["chat"], STREAMED);
    await openDeviceCache(queryClient, "u2");
    queryClient.setQueryData(SIDEBAR, { rows: 1 });
    queryClient.setQueryData(MESSAGES, { text: "hello" });
    hide();
    await until(() => entryKeys().length === 2);

    const sealedSidebar = stored.get(entryKeys()[0] ?? "");
    queryClient.removeQueries({ queryKey: MESSAGES });
    hide();
    await until(() => entryKeys().length === 1);
    expect(stored.get(entryKeys()[0] ?? "")).toBe(sealedSidebar);

    const restored = new QueryClient();
    await restoreDeviceCache(restored, "u2");
    expect([
      restored.getQueryData(SIDEBAR),
      restored.getQueryData(MESSAGES),
    ]).toEqual([{ rows: 1 }, undefined]);

    const [only] = entryKeys();
    const manifest = stored.get("cache:u2") as { hashes: string[] };
    stored.set("cache:u2", { ...manifest, hashes: [...manifest.hashes, "x"] });
    stored.set("cache:u2:x", stored.get(only ?? ""));
    const swapped = new QueryClient();
    await restoreDeviceCache(swapped, "u2");
    expect(swapped.getQueryCache().getAll()).toHaveLength(1);
    await wipeDeviceCache();
  });
});
