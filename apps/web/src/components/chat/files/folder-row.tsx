import type { ExternalId } from "@avazal/schema/chat/ids";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon, FolderIcon } from "@phosphor-icons/react";
import type { KeyboardEvent } from "react";
import type { FileGroup } from "@/chat/media/file-kinds";
import { FileRow } from "@/components/chat/files/file-row";
import { FILE_ROW } from "@/components/chat/files/file-row-class";

export function FolderRow({
  group,
  onMove,
  onSelect,
  onToggle,
  open,
  selected,
}: {
  readonly group: FileGroup;
  readonly onMove: (event: KeyboardEvent) => void;
  readonly onSelect: (fileId: ExternalId) => void;
  readonly onToggle: () => void;
  readonly open: boolean;
  readonly selected: ExternalId | null;
}) {
  return (
    <li className="flex flex-col gap-px">
      <button
        aria-expanded={open}
        className={cn(FILE_ROW, "pl-2")}
        onClick={onToggle}
        type="button"
      >
        <span className="flex w-3.5 shrink-0 justify-center">
          <CaretRightIcon
            className={cn("size-2.5 text-ink-subtle", open && "rotate-90")}
            weight="bold"
          />
        </span>
        <FolderIcon className="size-3.75 shrink-0 text-icon" />
        <span className="min-w-0 flex-1 truncate">{group.label}</span>
        <span className="text-ink-subtle text-xs tabular-nums">
          {group.entries.length}
        </span>
      </button>
      {open ? (
        <ul className="flex flex-col gap-px">
          {group.entries.map((entry) => (
            <FileRow
              active={entry.file.id === selected}
              entry={entry}
              key={entry.file.id}
              onMove={onMove}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
