import { describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { decodeData, encodeData } from "@/data/device-cache/codec";
import { hydrateQueries, persistable } from "@/data/device-cache/persist";
import {
  forgetResumes,
  resumeRestored,
  savedResumes,
  takeResume,
  trackResume,
} from "@/data/device-cache/resume-points";
import { polled, STREAMED } from "@/data/policy";

const AT = new Date("2026-11-02T10:00:00.000Z");

const roundTrip = (queryClient: QueryClient) =>
  persistable(queryClient).flatMap((query) => {
    const text = encodeData(query);
    return text === null ? [] : [decodeData(text) as typeof query];
  });

describe("device cache entries", () => {
  test("keeps long-lived queries, restores dates, and marks them stale", async () => {
    const before = new QueryClient();
    before.setQueryDefaults(["chat"], STREAMED);
    before.setQueryDefaults(["mail"], polled(1000));
    before.setQueryDefaults(["volatile"], { gcTime: 60_000 });
    before.setQueryData(["chat", "sidebar"], { rows: [{ at: AT }] });
    before.setQueryData(["mail", "inbox"], { threads: ["t1"] });
    before.setQueryData(["volatile"], { now: 1 });
    class Label {
      readonly name = "x";
    }
    before.setQueryData(["chat", "label"], new Label());

    const after = new QueryClient();
    await hydrateQueries(after, roundTrip(before));

    const sidebar = after.getQueryData<{ rows: { at: Date }[] }>([
      "chat",
      "sidebar",
    ]);
    expect(sidebar?.rows[0]?.at).toEqual(AT);
    expect(sidebar?.rows[0]?.at).toBeInstanceOf(Date);
    expect(after.getQueryData(["mail", "inbox"])).toEqual({ threads: ["t1"] });
    expect(after.getQueryData(["volatile"])).toBeUndefined();
    expect(after.getQueryData(["chat", "label"])).toBeUndefined();
    expect(after.getQueryState(["chat", "sidebar"])?.isInvalidated).toBe(true);
    expect(roundTrip(after).map((query) => query.queryKey)).toEqual(
      roundTrip(before).map((query) => query.queryKey)
    );
  });

  test("restored queries a live feed vouched for stay fresh until it replays", async () => {
    const before = new QueryClient();
    before.setQueryDefaults(["chat"], STREAMED);
    before.setQueryData(["chat", "w", "messages", "a"], { n: 1 });
    before.setQueryData(["chat", "w", "messages", "b"], { n: 2 });
    before.setQueryData(["chat", "w", "sidebar"], { n: 3 });
    await before.invalidateQueries({
      queryKey: ["chat", "w", "messages", "b"],
      refetchType: "none",
    });
    trackResume("chat:w", (key) => key[2] === "messages", {
      since: 0,
      through: 7,
    });
    const queries = roundTrip(before);
    const after = new QueryClient();
    await hydrateQueries(
      after,
      queries,
      resumeRestored(after, savedResumes(queries))
    );
    const invalidated = (key: string[]) =>
      after.getQueryState(key)?.isInvalidated;
    expect([
      invalidated(["chat", "w", "messages", "a"]),
      invalidated(["chat", "w", "messages", "b"]),
      invalidated(["chat", "w", "sidebar"]),
    ]).toEqual([false, true, true]);
    expect(takeResume("chat:w")).toEqual({ since: 0, through: 7 });
    expect(takeResume("chat:w")).toBeUndefined();
    forgetResumes();
  });

  test("an infinite list keeps only its first pages on the device", () => {
    const before = new QueryClient();
    before.setQueryDefaults(["log"], {
      ...STREAMED,
      meta: { persistPages: 2 },
    });
    before.setQueryData(["log"], {
      pages: [["a"], ["b"], ["c"]],
      pageParams: ["", "b", "c"],
    });
    expect(roundTrip(before)[0]?.state.data).toEqual({
      pages: [["a"], ["b"]],
      pageParams: ["", "b"],
    });
  });

  test("keeps restored data when a fetch that started before the restore is abandoned", async () => {
    const before = new QueryClient();
    before.setQueryDefaults(["chat"], STREAMED);
    before.setQueryData(["chat", "canvas"], { text: "cached" });
    const after = new QueryClient();
    const observer = new QueryObserver(after, {
      queryKey: ["chat", "canvas"],
      queryFn: ({ signal }) =>
        new Promise<{ text: string }>((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason));
        }),
      ...STREAMED,
    });
    const unsubscribe = observer.subscribe(() => undefined);
    await hydrateQueries(after, roundTrip(before));
    unsubscribe();
    await Promise.resolve();
    expect(after.getQueryData(["chat", "canvas"])).toEqual({ text: "cached" });
  });
});
