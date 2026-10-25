import type { FileEntry } from "@avazal/schema/chat-surfaces";
import { cn } from "@avazal/ui/lib/utils";
import { fileDay, fileTitle, isImageFile } from "@/chat/file-kinds";
import { useChatDirectory } from "@/components/chat/chat-context";
import type { FileLabels } from "@/components/chat/files/use-file-labels";
import { FileImage } from "@/components/chat/surfaces/file-image";
import { FileTile } from "@/components/chat/surfaces/file-tile";

export function FileGridCard({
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
        "flex min-w-0 flex-col gap-2 rounded-lg p-2 text-left outline-none hover:bg-alpha-4 focus-visible:inset-ring focus-visible:inset-ring-tab-edge",
        selected && "bg-chip hover:bg-chip"
      )}
      onClick={onSelect}
      type="button"
    >
      <span className="inset-ring inset-ring-border flex aspect-4/3 w-full items-center justify-center overflow-hidden rounded-md bg-alpha-4">
        {isImageFile(entry.file) ? (
          <FileImage file={entry.file} variant="thumb" />
        ) : (
          <FileTile className="size-10 rounded-lg" file={entry.file} />
        )}
      </span>
      <span className="flex min-w-0 flex-col px-1">
        <span className="truncate font-medium text-ink text-label leading-4.5">
          {fileTitle(entry.file)}
        </span>
        <span className="truncate text-ink-subtle text-xs">
          {[labels.sharer, fileDay(entry.sharedAt, now)]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
    </button>
  );
}
