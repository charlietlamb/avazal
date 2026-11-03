import { describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { hydrateText, snapshotText } from "@/data/device-cache/persist";
import { polled, STREAMED } from "@/data/policy";

const AT = new Date("2026-11-02T10:00:00.000Z");

describe("device cache snapshot", () => {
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
    await hydrateText(after, snapshotText(before));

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
});
