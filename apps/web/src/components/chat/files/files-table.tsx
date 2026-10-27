import { formatSize } from "@avazal/schema/attachment";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { FileEntry } from "@avazal/schema/chat-surfaces";
import { type DataColumn, DataTable } from "@avazal/ui/components/data-table";
import { iconButtonVariants } from "@avazal/ui/lib/icon-button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { memberSpeaker } from "@/chat/chat-directory";
import { fileDay, fileTitle } from "@/chat/file-kinds";
import { fileLinkAttributes } from "@/chat/file-links";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { DownloadIcon } from "@/components/chat/chat-icons";
import { fileKindOf } from "@/components/chat/file-kind";
import { FileRowMenu } from "@/components/chat/files/file-row-menu";
import type { FileLabels } from "@/components/chat/files/use-file-labels";
import { useFileHref } from "@/components/chat/surfaces/file-image";
import { fileExtension } from "@/mail/compose-attachments";

const META = "truncate text-ink-subtle text-xs tabular-nums leading-4";

export function FilesTable({
  entries,
  labelsOf,
  onSelect,
  selected,
}: {
  readonly entries: readonly FileEntry[];
  readonly labelsOf: (entry: FileEntry) => FileLabels;
  readonly onSelect: (fileId: ExternalId) => void;
  readonly selected: ExternalId | null;
}) {
  const { members, now } = useChatDirectory();
  const hrefOf = useFileHref();
  const columns: readonly DataColumn<FileEntry>[] = [
    {
      id: "name",
      header: "Name",
      cell: (entry) => {
        const { icon: Glyph, tone } = fileKindOf(
          fileExtension(entry.file.name) || (entry.file.fileType ?? "")
        );
        return (
          <>
            <Glyph className={cn("size-3.5 shrink-0", tone)} weight="bold" />
            <span className="truncate font-medium text-ink-menu text-label leading-4.5">
              {fileTitle(entry.file)}
            </span>
          </>
        );
      },
    },
    {
      id: "sharer",
      header: "Shared by",
      className: "w-50",
      cell: (entry) =>
        entry.sharedBy === null ? null : (
          <>
            <ChatAvatar
              size="xs"
              speaker={memberSpeaker(members, entry.sharedBy)}
            />
            <span className="truncate text-ink-muted text-label leading-4.5">
              {labelsOf(entry).sharer}
            </span>
          </>
        ),
    },
    {
      id: "size",
      header: "Size",
      className: "w-20",
      align: "end",
      cell: (entry) => (
        <span className={META}>
          {entry.file.size === null ? "—" : formatSize(entry.file.size)}
        </span>
      ),
    },
    {
      id: "shared",
      header: "Shared",
      className: "w-22.5",
      align: "end",
      cell: (entry) => (
        <span className={META}>{fileDay(entry.sharedAt, now)}</span>
      ),
    },
  ];
  return (
    <DataTable
      actions={(entry) => {
        const href = hrefOf(entry.file, "full");
        return (
          <>
            {href === null ? null : (
              <a
                aria-label={`Download ${fileTitle(entry.file)}`}
                className={iconButtonVariants({
                  size: "sm",
                  variant: "secondary",
                })}
                href={href}
                {...fileLinkAttributes("download", entry.file.name)}
              >
                <DownloadIcon />
              </a>
            )}
            <FileRowMenu entry={entry} />
          </>
        );
      }}
      className="px-3 pb-1.5"
      columns={columns}
      isSelected={(entry) => entry.file.id === selected}
      label="Files"
      rowKey={(entry) => entry.file.id}
      rowOverlay={(entry) => (
        <button
          aria-label={`Preview ${fileTitle(entry.file)}`}
          aria-pressed={entry.file.id === selected}
          className="absolute inset-0 rounded-md outline-none focus-visible:ring-1 focus-visible:ring-tab-edge focus-visible:ring-inset"
          data-row-link=""
          onClick={() => onSelect(entry.file.id)}
          type="button"
        />
      )}
      rows={entries}
    />
  );
}
