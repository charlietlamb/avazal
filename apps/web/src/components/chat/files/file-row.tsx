import type { FileEntry } from "@avazal/schema/chat-surfaces";
import { cn } from "@avazal/ui/lib/utils";
import { fileDay, fileTitle, kindLabel } from "@/chat/file-kinds";
import { useChatDirectory } from "@/components/chat/chat-context";
import type { FileLabels } from "@/components/chat/files/use-file-labels";
import { FileTile } from "@/components/chat/surfaces/file-tile";

export function FileRow({
  entry,
  labels,
  onSelect,
  selected,
}: {
  readonly entry: FileEntry;
  readonly labels: FileLabels;
  readonly onSelect: () => void;
  readonly selected: boolean;
}) {
  const { now } = useChatDirectory();
  return (
    <button
      aria-pressed={selected}
      className={cn(
        "flex h-12 w-full shrink-0 items-center gap-2.5 rounded-lg px-3 text-left outline-none hover:bg-alpha-4 focus-visible:ring-1 focus-visible:ring-tab-edge focus-visible:ring-inset",
        selected && "bg-chip hover:bg-chip"
      )}
      onClick={onSelect}
      type="button"
    >
      <FileTile file={entry.file} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-ink text-label leading-4.5">
          {fileTitle(entry.file)}
        </span>
        <span className="truncate text-ink-subtle text-xs">
          {[labels.sharer, labels.place].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span className="w-22.5 shrink-0 truncate text-ink-faint text-xs">
        {kindLabel(entry.kind)}
      </span>
      <span className="w-20 shrink-0 truncate text-right text-ink-subtle text-xs tabular-nums">
        {fileDay(entry.sharedAt, now)}
      </span>
    </button>
  );
}
