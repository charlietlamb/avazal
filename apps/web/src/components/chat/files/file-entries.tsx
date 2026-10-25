import type { ExternalId } from "@avazal/schema/chat-ids";
import type { FileEntry } from "@avazal/schema/chat-surfaces";
import type { FilesLayout } from "@/chat/surfaces-ui";
import { FileGridCard } from "@/components/chat/files/file-grid-card";
import { FileRow } from "@/components/chat/files/file-row";
import type { FileLabels } from "@/components/chat/files/use-file-labels";

export function FileEntries({
  entries,
  labelsOf,
  layout,
  onSelect,
  selected,
}: {
  readonly entries: readonly FileEntry[];
  readonly labelsOf: (entry: FileEntry) => FileLabels;
  readonly layout: FilesLayout;
  readonly onSelect: (fileId: ExternalId) => void;
  readonly selected: ExternalId | null;
}) {
  if (layout === "grid") {
    return (
      <div className="grid grid-cols-3 gap-2 px-4 pb-6 lg:grid-cols-4 2xl:grid-cols-5">
        {entries.map((entry) => (
          <FileGridCard
            entry={entry}
            key={entry.file.id}
            labels={labelsOf(entry)}
            onSelect={() => onSelect(entry.file.id)}
            selected={entry.file.id === selected}
          />
        ))}
      </div>
    );
  }
  return (
    <div className="flex flex-col px-3 pb-6">
      {entries.map((entry) => (
        <FileRow
          entry={entry}
          key={entry.file.id}
          labels={labelsOf(entry)}
          onSelect={() => onSelect(entry.file.id)}
          selected={entry.file.id === selected}
        />
      ))}
    </div>
  );
}
