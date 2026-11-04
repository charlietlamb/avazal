import { describe, expect, test } from "bun:test";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import {
  MAX_RESOLVE_URLS,
  type ResolvedRefs,
} from "@avazal/schema/refs/refs-api";
import { refBatcher } from "@/objects/ref-batch";

const summary = (key: string): ObjectSummary => ({
  _tag: "MailThread",
  id: `mthr_${key}`,
  url: `https://avazal.test/${key}`,
  title: key,
  lastAt: new Date(0),
});

const serving = (
  calls: (readonly string[])[],
  fail?: (urls: readonly string[]) => boolean
) =>
  refBatcher((urls) => {
    calls.push(urls);
    if (fail?.(urls)) {
      return Promise.reject(new Error("resolve failed"));
    }
    return Promise.resolve(
      Object.fromEntries(
        urls
          .filter((url) => !url.includes("unknown"))
          .map((url) => [url, summary(url)])
      ) as ResolvedRefs
    );
  });

describe("refBatcher", () => {
  test("refs asked for in the same tick share one request", async () => {
    const calls: (readonly string[])[] = [];
    const resolve = serving(calls);
    const found = await Promise.all([resolve("a", "a"), resolve("b", "b")]);
    expect(calls).toEqual([["a", "b"]]);
    expect(found).toEqual([summary("a"), summary("b")]);
  });

  test("a batch over the limit splits into chunks", async () => {
    const calls: (readonly string[])[] = [];
    const resolve = serving(calls);
    const keys = Array.from(
      { length: MAX_RESOLVE_URLS + 1 },
      (_, index) => `k${index}`
    );
    await Promise.all(keys.map((key) => resolve(key, key)));
    expect(calls.map((urls) => urls.length)).toEqual([MAX_RESOLVE_URLS, 1]);
  });

  test("every caller asking for the same ref gets the answer", async () => {
    const calls: (readonly string[])[] = [];
    const resolve = serving(calls);
    const found = await Promise.all([resolve("a", "a"), resolve("a", "a")]);
    expect(calls).toEqual([["a"]]);
    expect(found).toEqual([summary("a"), summary("a")]);
  });

  test("a failed chunk rejects only its own callers", async () => {
    const calls: (readonly string[])[] = [];
    const resolve = serving(calls, (urls) => urls.includes("k0"));
    const keys = Array.from(
      { length: MAX_RESOLVE_URLS + 1 },
      (_, index) => `k${index}`
    );
    const results = await Promise.allSettled(
      keys.map((key) => resolve(key, key))
    );
    expect(results.filter(({ status }) => status === "rejected")).toHaveLength(
      MAX_RESOLVE_URLS
    );
    expect(results.at(-1)).toEqual({
      status: "fulfilled",
      value: summary(`k${MAX_RESOLVE_URLS}`),
    });
  });

  test("a ref the server does not know resolves to null", async () => {
    const resolve = serving([]);
    expect(await resolve("unknown", "unknown")).toBeNull();
  });
});
