import type { ReactNode } from "react";
import { MediaLoading } from "@/components/chat/media-loading";
import type { StreamWindow } from "@/components/chat/use-stream-virtualizer";

export function VirtualRows({
  linked,
  renderRow,
  stream: { rows, size, virtualizer },
}: {
  readonly linked?: number;
  readonly renderRow: (index: number) => ReactNode;
  readonly stream: StreamWindow;
}) {
  const before = rows[0]?.start ?? 0;
  const after = size - (rows.at(-1)?.end ?? 0);
  return (
    <MediaLoading value="eager">
      <div
        className="flex flex-col"
        style={{ paddingBottom: after, paddingTop: before }}
      >
        {rows.map((row) => (
          <div
            className="flex flex-col"
            data-index={row.index}
            data-linked-message={row.index === linked ? "" : undefined}
            key={row.key}
            ref={virtualizer.measureElement}
          >
            {renderRow(row.index)}
          </div>
        ))}
      </div>
    </MediaLoading>
  );
}
