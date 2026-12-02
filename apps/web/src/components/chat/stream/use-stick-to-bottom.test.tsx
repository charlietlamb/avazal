import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { VirtualItem } from "@tanstack/react-virtual";
import { Window } from "happy-dom";
import { act, useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { useStickToBottom } from "@/components/chat/stream/use-stick-to-bottom";
import type { StreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";

const VIEWPORT_PX = 400;
const HISTORY_PX = 2000;

const virtualizer = {
  elementsCache: new Map(),
  getTotalSize: () => 0,
  getVirtualItemForOffset: () => undefined,
  measurementsCache: [],
  scrollDirection: null,
  scrollOffset: 0,
  scrollToIndex: () => undefined,
  shouldAdjustScrollPositionOnItemSizeChange: undefined,
} as unknown as StreamVirtualizer;

const rowAbove: VirtualItem = {
  end: 56,
  index: 0,
  key: "row",
  lane: 0,
  size: 56,
  start: 0,
};

const adjustsFor = (row: VirtualItem) =>
  virtualizer.shouldAdjustScrollPositionOnItemSizeChange?.(
    row,
    -20,
    virtualizer
  );

const sizeScroller = (element: HTMLElement, height: number) => {
  Object.defineProperty(element, "scrollHeight", {
    configurable: true,
    value: height,
  });
  Object.defineProperty(element, "clientHeight", {
    configurable: true,
    value: VIEWPORT_PX,
  });
};

interface Probe {
  onNearTop?: () => void;
  onScroll: () => void;
}

function Stream({
  fromTop,
  loading,
  onNearTop,
  onScroll,
  sent,
}: {
  readonly fromTop?: boolean;
  readonly loading?: boolean;
  readonly onNearTop: () => void;
  readonly onScroll: (scroll: Probe["onScroll"]) => void;
  readonly sent: string | undefined;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const stick = useStickToBottom({
    content,
    fromTop,
    loading,
    onNearTop,
    resetKey: "chcv_stick",
    scroller,
    sent,
    target: undefined,
    virtualizer,
  });
  useLayoutEffect(() => onScroll(stick.onScroll), [onScroll, stick.onScroll]);
  return (
    <div data-scroller="" ref={scroller}>
      <div ref={content} />
    </div>
  );
}

const mount = () => {
  const window = new Window();
  Object.assign(globalThis, {
    window,
    document: window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
    ResizeObserver: window.ResizeObserver,
  });
  const host = window.document.createElement("div");
  window.document.body.append(host);
  const root = createRoot(host as unknown as HTMLElement);
  const probe: Probe = { onScroll: () => undefined };
  const client = new QueryClient();
  const update = (onScroll: Probe["onScroll"]) => {
    probe.onScroll = onScroll;
  };
  const nearTop = () => probe.onNearTop?.();
  const render = (
    sent: string | undefined,
    opening: { fromTop?: boolean; loading?: boolean } = {}
  ) =>
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <Stream
            {...opening}
            onNearTop={nearTop}
            onScroll={update}
            sent={sent}
          />
        </QueryClientProvider>
      )
    );
  const scroller = () =>
    host.querySelector("[data-scroller]") as unknown as HTMLElement;
  return { probe, render, root, scroller };
};

const readFrom = (scroller: HTMLElement, probe: Probe, gap: number) => {
  scroller.scrollTop = scroller.scrollHeight - VIEWPORT_PX;
  act(() => probe.onScroll());
  scroller.scrollTop = scroller.scrollHeight - VIEWPORT_PX - gap;
  act(() => probe.onScroll());
};

test("sending pins the stream to the bottom from anywhere in history", async () => {
  const stream = mount();
  await stream.render(undefined);
  const scroller = stream.scroller();
  sizeScroller(scroller, HISTORY_PX);
  for (const gap of [120, HISTORY_PX - VIEWPORT_PX]) {
    readFrom(scroller, stream.probe, gap);
    sizeScroller(scroller, HISTORY_PX + 60);
    await stream.render(`pending:${gap}`);
    expect(scroller.scrollTop).toBe(HISTORY_PX + 60 - VIEWPORT_PX);
    expect(virtualizer.scrollOffset).toBe(scroller.scrollTop);
    sizeScroller(scroller, HISTORY_PX);
  }
  act(() => stream.root.unmount());
});

test("a stream opens pinned to the bottom, or at the top when asked", async () => {
  for (const [fromTop, expected] of [
    [false, HISTORY_PX - VIEWPORT_PX],
    [true, 0],
  ] as const) {
    const stream = mount();
    await stream.render(undefined, { fromTop, loading: true });
    const scroller = stream.scroller();
    sizeScroller(scroller, HISTORY_PX);
    scroller.scrollTop = 300;
    await stream.render(undefined, { fromTop });
    expect(scroller.scrollTop).toBe(expected);
    expect(virtualizer.scrollOffset).toBe(expected);
    act(() => stream.root.unmount());
  }
});

test("someone else's message leaves a reader where they are", async () => {
  const stream = mount();
  await stream.render(undefined);
  const scroller = stream.scroller();
  sizeScroller(scroller, HISTORY_PX);
  readFrom(scroller, stream.probe, 300);
  const reading = scroller.scrollTop;
  sizeScroller(scroller, HISTORY_PX + 60);
  await stream.render(undefined);
  expect(scroller.scrollTop).toBe(reading);
  act(() => stream.root.unmount());
});

test("a send that lands and leaves the outbox does not scroll again", async () => {
  const stream = mount();
  await stream.render("pending:first");
  const scroller = stream.scroller();
  sizeScroller(scroller, HISTORY_PX);
  readFrom(scroller, stream.probe, 300);
  const reading = scroller.scrollTop;
  await stream.render(undefined);
  await stream.render("pending:first");
  expect(scroller.scrollTop).toBe(reading);
  act(() => stream.root.unmount());
});

test("rows resizing above the viewport only move a reader, never a pinned stream", async () => {
  const stream = mount();
  await stream.render(undefined);
  const scroller = stream.scroller();
  sizeScroller(scroller, HISTORY_PX);
  virtualizer.scrollOffset = HISTORY_PX - VIEWPORT_PX;
  expect(adjustsFor(rowAbove)).toBe(false);
  readFrom(scroller, stream.probe, 300);
  virtualizer.scrollOffset = scroller.scrollTop;
  expect(adjustsFor(rowAbove)).toBe(true);
  expect(adjustsFor({ ...rowAbove, start: HISTORY_PX })).toBe(false);
  act(() => stream.root.unmount());
});

test("scrolling up a few pixels from the bottom lets go of it", async () => {
  const stream = mount();
  await stream.render(undefined);
  const scroller = stream.scroller();
  sizeScroller(scroller, HISTORY_PX);
  readFrom(scroller, stream.probe, 12);
  virtualizer.scrollOffset = scroller.scrollTop;
  expect(adjustsFor(rowAbove)).toBe(true);
  act(() => stream.root.unmount());
});

test("scrolling back down near the bottom settles there", async () => {
  const stream = mount();
  await stream.render(undefined);
  const scroller = stream.scroller();
  sizeScroller(scroller, HISTORY_PX);
  readFrom(scroller, stream.probe, 300);
  scroller.scrollTop = HISTORY_PX - VIEWPORT_PX - 20;
  act(() => stream.probe.onScroll());
  virtualizer.scrollOffset = scroller.scrollTop;
  expect(adjustsFor(rowAbove)).toBe(false);
  act(() => stream.root.unmount());
});

test("rows measured above a reader scrolling up keep the reading position", async () => {
  const stream = mount();
  await stream.render(undefined);
  const scroller = stream.scroller();
  sizeScroller(scroller, HISTORY_PX);
  readFrom(scroller, stream.probe, 300);
  virtualizer.scrollOffset = scroller.scrollTop;
  virtualizer.scrollDirection = "backward";
  expect(adjustsFor(rowAbove)).toBe(true);
  virtualizer.scrollDirection = null;
  act(() => stream.root.unmount());
});

test("older history loads against the offset the reader just scrolled to", async () => {
  const stream = mount();
  await stream.render(undefined);
  const scroller = stream.scroller();
  sizeScroller(scroller, HISTORY_PX);
  readFrom(scroller, stream.probe, 300);
  const offsets: number[] = [];
  stream.probe.onNearTop = () => offsets.push(virtualizer.scrollOffset ?? -1);
  virtualizer.scrollOffset = HISTORY_PX - VIEWPORT_PX;
  scroller.scrollTop = 0;
  act(() => stream.probe.onScroll());
  expect(offsets.at(-1)).toBe(0);
  act(() => stream.root.unmount());
});
