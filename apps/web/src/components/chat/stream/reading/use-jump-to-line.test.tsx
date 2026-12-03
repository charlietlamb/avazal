import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { useJumpToLine } from "@/components/chat/stream/reading/use-jump-to-line";
import type { StreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";

interface Probe {
  jump: () => void;
}

function Stream({
  line,
  probe,
  virtualizer,
}: {
  readonly line: number | null;
  readonly probe: (jump: Probe["jump"]) => void;
  readonly virtualizer: StreamVirtualizer;
}) {
  const jump = useJumpToLine(virtualizer, line);
  useLayoutEffect(() => probe(jump), [jump, probe]);
  return null;
}

const mount = () => {
  const window = new Window();
  Object.assign(globalThis, {
    window,
    document: window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const scrolls: number[] = [];
  const aligns: string[] = [];
  const virtualizer = {
    scrollToIndex: (index: number, options: { readonly align: string }) => {
      scrolls.push(index);
      aligns.push(options.align);
    },
  } as unknown as StreamVirtualizer;
  const root = createRoot(
    window.document.createElement("div") as unknown as HTMLElement
  );
  const probe: Probe = { jump: () => undefined };
  const update = (jump: Probe["jump"]) => {
    probe.jump = jump;
  };
  const render = (line: number | null) =>
    act(() =>
      root.render(
        <Stream line={line} probe={update} virtualizer={virtualizer} />
      )
    );
  return { aligns, probe, render, root, scrolls, window };
};

test("jumping puts the New line at the top of the stream", async () => {
  const stream = mount();
  await stream.render(40);
  act(() => stream.probe.jump());
  expect(stream.scrolls).toEqual([40]);
  expect(stream.aligns).toEqual(["start"]);
  act(() => stream.root.unmount());
});

test("older messages loaded mid-jump re-aim at the line's new index", async () => {
  const stream = mount();
  await stream.render(40);
  act(() => stream.probe.jump());
  await stream.render(90);
  expect(stream.scrolls).toEqual([40, 90]);
  act(() => stream.root.unmount());
});

test("once the reader scrolls, loading older messages leaves them be", async () => {
  const stream = mount();
  await stream.render(40);
  act(() => stream.probe.jump());
  stream.window.document.dispatchEvent(new stream.window.Event("wheel"));
  await stream.render(90);
  expect(stream.scrolls).toEqual([40]);
  act(() => stream.root.unmount());
});

test("without a jump, loading older messages never scrolls", async () => {
  const stream = mount();
  await stream.render(40);
  await stream.render(90);
  expect(stream.scrolls).toEqual([]);
  act(() => stream.root.unmount());
});
