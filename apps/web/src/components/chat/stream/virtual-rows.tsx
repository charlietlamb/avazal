import type { VirtualItem } from "@tanstack/react-virtual";
import { type ReactNode, useCallback, useRef } from "react";
import { MediaLoading } from "@/components/chat/media/media-loading";
import {
  type StreamWindow,
  useMeasureMountedRows,
} from "@/components/chat/stream/use-stream-virtualizer";

const settleLanding = (
  node: HTMLDivElement,
  previous: { at: number; key: VirtualItem["key"] } | null,
  key: VirtualItem["key"]
) => {
  const now = performance.now();
  if (previous?.key !== key) {
    return { at: now, key };
  }
  for (const animation of node.getAnimations()) {
    animation.currentTime = now - previous.at;
  }
  return previous;
};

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
  const linkedKey = rows.find((row) => row.index === linked)?.key;
  const settle = useCallback(
    (node: HTMLDivElement | null) => {
      virtualizer.measureElement(node);
      if (node !== null && linkedKey !== undefined) {
        landing.current = settleLanding(node, landing.current, linkedKey);
      }
    },
    [linkedKey, virtualizer]
  );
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
              ref={row.index === linked ? settle : virtualizer.measureElement}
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
