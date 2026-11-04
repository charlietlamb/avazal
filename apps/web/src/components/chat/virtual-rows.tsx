import type { ReactNode } from "react";
import type { StreamVirtualizer } from "@/components/chat/use-stream-virtualizer";

export function VirtualRows({
  linked,
  renderRow,
  virtualizer,
}: {
  readonly linked?: number;
  readonly renderRow: (index: number) => ReactNode;
  readonly virtualizer: StreamVirtualizer;
}) {
  const rows = virtualizer.getVirtualItems();
  const before = rows[0]?.start ?? 0;
  const after = virtualizer.getTotalSize() - (rows.at(-1)?.end ?? 0);
  return (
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
  );
}
