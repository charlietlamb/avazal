import type { ExternalId } from "@avazal/schema/chat/ids";
import type { FileEntry } from "@avazal/schema/chat/surfaces";
import { cn } from "@avazal/ui/lib/utils";
import type { KeyboardEvent } from "react";
import { fileTitle } from "@/chat/media/file-kinds";
import { FileKindIcon } from "@/components/chat/files/file-kind-icon";
import { FILE_ROW } from "@/components/chat/files/file-row-class";

export function FileRow({
  active,
  entry,
  onMove,
  onSelect,
}: {
  readonly active: boolean;
  readonly entry: FileEntry;
  readonly onMove: (event: KeyboardEvent) => void;
  readonly onSelect: (fileId: ExternalId) => void;
}) {
  return (
    <li>
      <button
        aria-current={active ? "true" : undefined}
        className={cn(
          FILE_ROW,
          "pl-7",
          active && "bg-selected text-ink hover:bg-selected"
        )}
        data-file-row={entry.file.id}
        onClick={() => onSelect(entry.file.id)}
        onKeyDown={onMove}
        type="button"
      >
        <FileKindIcon className="size-3.75" file={entry.file} />
        <span className="min-w-0 truncate">{fileTitle(entry.file)}</span>
      </button>
    </li>
  );
}
