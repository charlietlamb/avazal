import { describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { decodeData, encodeData } from "@/data/device-cache/codec";
import { hydrateQueries, persistable } from "@/data/device-cache/persist";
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
