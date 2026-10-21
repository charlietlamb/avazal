import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { createPanelToasts } from "@/mail/panel-toasts";

const manual = () => {
  const pending = new Map<number, () => void>();
  let next = 0;
  return {
    pending,
    schedule: (run: () => void) => {
      const id = next++;
      pending.set(id, run);
      return () => pending.delete(id);
    },
  };
};

const render = () => createElement("span");

describe("panel toasts", () => {
  test("Z picks the newest toast whose undo is still live", () => {
    const clock = manual();
    const store = createPanelToasts(clock.schedule);
    const undone: string[] = [];
    store.show(
      {
        id: "send",
        render,
        undo: { run: () => undone.push("send"), until: 50 },
      },
      Number.POSITIVE_INFINITY,
      0
    );
    store.show(
      {
        id: "done",
        render,
        undo: { run: () => undone.push("done"), until: 30 },
      },
      4000,
      10
    );
    store.latestUndo(20)?.undo?.run();
    store.latestUndo(40)?.undo?.run();
    expect([undone, store.latestUndo(60)]).toEqual([
      ["done", "send"],
      undefined,
    ]);
  });

  test("a toast leaves after its duration and a repeat id replaces it", () => {
    const clock = manual();
    const store = createPanelToasts(clock.schedule);
    store.show({ id: "a", render, undo: null }, 4000, 0);
    store.show({ id: "a", render, undo: null }, 4000, 5);
    expect(store.snapshot()).toHaveLength(1);
    for (const run of [...clock.pending.values()]) {
      run();
    }
    expect(store.snapshot()).toEqual([]);
  });
});
