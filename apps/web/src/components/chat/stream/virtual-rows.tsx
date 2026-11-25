import type { VirtualItem } from "@tanstack/react-virtual";
import { type ReactNode, useRef } from "react";
import { MediaLoading } from "@/components/chat/media/media-loading";
import {
  type StreamWindow,
  useMeasureMountedRows,
} from "@/components/chat/stream/use-stream-virtualizer";

export function VirtualRows({
  linked,
  renderRow,
  stream: { rows, size, virtualizer },
}: {
  readonly linked?: number;
  readonly renderRow: (index: number) => ReactNode;
  readonly stream: StreamWindow;
}) {
  const list = useRef<HTMLDivElement>(null);
  const landing = useRef<{ at: number; key: VirtualItem["key"] } | null>(null);
  useMeasureMountedRows(virtualizer, list);
  const settle = (node: HTMLDivElement | null, key: VirtualItem["key"]) => {
    virtualizer.measureElement(node);
    if (node === null) {
      return;
    }
    if (landing.current?.key !== key) {
      landing.current = { at: performance.now(), key };
      return;
    }
    const elapsed = performance.now() - landing.current.at;
    for (const animation of node.getAnimations()) {
      animation.currentTime = elapsed;
    }
  };
  const before = rows[0]?.start ?? 0;
  const after = size - (rows.at(-1)?.end ?? 0);
  return (
    <MediaLoading value="eager">
      <div className="relative flex flex-col">
        <div
          aria-hidden
          className="skeleton-rows absolute inset-x-0 top-0"
          style={{ height: before }}
        />
        <div
          className="flex flex-col"
          ref={list}
          style={{ paddingBottom: after, paddingTop: before }}
        >
          {rows.map((row) => (
            <div
              className="flex flex-col bg-panel"
              data-index={row.index}
              data-linked-message={row.index === linked ? "" : undefined}
              key={row.key}
              ref={
                row.index === linked
                  ? (node) => settle(node, row.key)
                  : virtualizer.measureElement
              }
            >
              {renderRow(row.index)}
            </div>
          ))}
        </div>
        <div
          aria-hidden
          className="skeleton-rows absolute inset-x-0 bottom-0"
          style={{ height: after }}
        />
      </div>
    </MediaLoading>
  );
}
