import { describe, expect, test } from "bun:test";
import {
  createPanelToasts,
  enterLatest,
  type PanelNotifier,
  undoLatest,
} from "@avazal/ui/lib/notifications/panel-toasts";
import { createElement } from "react";

const recording = () => {
  const gone = new Map<string, () => void>();
  const shown: string[] = [];
  const dismissed: string[] = [];
  const notifier: PanelNotifier = {
    dismiss: (id) => dismissed.push(id),
    show: (id, _render, _duration, onGone) => {
      shown.push(id);
      gone.set(id, onGone);
    },
  };
  return { dismissed, gone, notifier, shown };
};

const render = () => createElement("span");

describe("panel toasts", () => {
  test("Z picks the newest toast whose undo is still live", () => {
    const store = createPanelToasts(recording().notifier);
    const undone: string[] = [];
    store.show(
      {
        id: "send",
        render,
        undo: { run: () => undone.push("send"), until: 50 },
      },
      Number.POSITIVE_INFINITY
    );
    store.show(
      {
        id: "done",
        render,
        undo: { run: () => undone.push("done"), until: 30 },
      },
      4000
    );
    store.latestUndo(20)?.run();
    store.latestUndo(40)?.run();
    expect([undone, store.latestUndo(60)]).toEqual([
      ["done", "send"],
      undefined,
    ]);
  });

  test("a toast that closes or is dismissed can no longer be undone", () => {
    const sonner = recording();
    const store = createPanelToasts(sonner.notifier);
    const undo = { run: () => undefined, until: 100 };
    store.show({ id: "a", render, undo }, 4000);
    store.show({ id: "b", render, undo }, 4000);
    sonner.gone.get("a")?.();
    store.dismiss("b");
    expect([store.latestUndo(0), sonner.dismissed, sonner.shown]).toEqual([
      undefined,
      ["b"],
      ["a", "b"],
    ]);
  });

  test("showing an id again moves its undo to the front", () => {
    const store = createPanelToasts(recording().notifier);
    const order: string[] = [];
    store.show(
      { id: "a", render, undo: { run: () => order.push("a"), until: 9 } },
      1
    );
    store.show(
      { id: "b", render, undo: { run: () => order.push("b"), until: 9 } },
      1
    );
    store.show(
      { id: "a", render, undo: { run: () => order.push("a2"), until: 9 } },
      1
    );
    store.latestUndo(0)?.run();
    expect(order).toEqual(["a2"]);
  });

  test("an undo offered without a toast is reachable by Z until withdrawn", () => {
    const sonner = recording();
    const store = createPanelToasts(sonner.notifier);
    const order: string[] = [];
    store.offer("inline", { run: () => order.push("inline"), until: 9 });
    store.latestUndo(0)?.run();
    store.offer("inline", null);
    expect([order, store.latestUndo(0), sonner.shown]).toEqual([
      ["inline"],
      undefined,
      [],
    ]);
  });

  test("Enter runs the newest toast's action until it closes", () => {
    const sonner = recording();
    const store = createPanelToasts(sonner.notifier);
    const opened: string[] = [];
    store.show(
      { enter: () => opened.push("a"), id: "a", render, undo: null },
      1
    );
    store.show(
      { enter: () => opened.push("b"), id: "b", render, undo: null },
      1
    );
    store.show({ id: "plain", render, undo: null }, 1);
    expect(enterLatest(store)).toBe(true);
    sonner.gone.get("b")?.();
    enterLatest(store);
    store.dismiss("a");
    expect([opened, enterLatest(store)]).toEqual([["b", "a"], false]);
  });

  test("undoLatest runs the newest live undo and says whether it found one", () => {
    const store = createPanelToasts(recording().notifier);
    const order: string[] = [];
    expect(undoLatest(store)).toBe(false);
    store.show(
      {
        id: "a",
        render,
        undo: { run: () => order.push("a"), until: Date.now() + 1000 },
      },
      1
    );
    expect(undoLatest(store)).toBe(true);
    expect(order).toEqual(["a"]);
  });
});
