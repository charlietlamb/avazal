import { expect, test } from "bun:test";
import { useStableMap } from "@/lib/use-stable-map";
import { renderHook, withDom } from "@/testing/render-hook";

const row = () => ({
  name: "general",
  latestMessageAt: new Date("2026-11-29T12:00:00Z"),
});

test("keeps the held map when a refetch only recreates equal Dates", async () => {
  await withDom(async () => {
    let next = new Map([["C1", row()]]);
    const hook = await renderHook(() => useStableMap(next));
    const held = hook.current();
    next = new Map([["C1", row()]]);
    await hook.rerender();
    expect(hook.current()).toBe(held);
    await hook.unmount();
  });
});

test("takes the new map when a Date actually changes", async () => {
  await withDom(async () => {
    let next = new Map([["C1", row()]]);
    const hook = await renderHook(() => useStableMap(next));
    const changed = new Map([
      ["C1", { ...row(), latestMessageAt: new Date("2026-11-29T12:01:00Z") }],
    ]);
    next = changed;
    await hook.rerender();
    expect(hook.current()).toBe(changed);
    await hook.unmount();
  });
});
