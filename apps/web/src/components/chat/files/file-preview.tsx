import type { FileEntry } from "@avazal/schema/chat/surfaces";
import { formatSize } from "@avazal/schema/mail/content/attachment";
import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon, ChatCircleIcon } from "@phosphor-icons/react";
import { fileDay, fileKindLabel, fileTitle } from "@/chat/media/file-kinds";
import { fileLinkAttributes } from "@/chat/media/file-links";
import { DownloadIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { FileKindIcon } from "@/components/chat/files/file-kind-icon";
import { Stage } from "@/components/chat/files/file-preview-stage";
import type { FileLabels } from "@/components/chat/files/use-file-labels";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useFileHref } from "@/components/chat/surfaces/file-image";
import { HEADER_ICON_BUTTON } from "@/documents/document/document-header-actions";

export function FilePreview({
  entry,
  labels,
}: {
  readonly entry: FileEntry;
  readonly labels: FileLabels;
}) {
  const { now } = useChatDirectory();
  const href = useFileHref()(entry.file, "full");
  const meta = [
    labels.sharer,
    fileDay(entry.sharedAt, now),
    entry.file.size === null ? null : formatSize(entry.file.size),
  ].filter((part) => part !== null);
  return (
    <section
      aria-label={`Preview of ${fileTitle(entry.file)}`}
      className="flex min-w-0 flex-1 flex-col"
    >
      <header className="flex h-12 shrink-0 items-center gap-1.5 pr-3 pl-5 shadow-[inset_0_-1px_0_var(--color-border)]">
        <FileKindIcon className="size-3.75" file={entry.file} />
        <span className="shrink-0 text-ink-faint text-label">
          {fileKindLabel(entry.kind)}
        </span>
        <CaretRightIcon
          aria-hidden="true"
          className="size-2.5 shrink-0 text-ink-subtle"
          weight="bold"
        />
        <h2 className="min-w-0 truncate font-medium text-ink text-label">
          {fileTitle(entry.file)}
        </h2>
        <span className="shrink-0 truncate pl-1.5 text-ink-subtle text-xs">
          {meta.join(" · ")}
        </span>
        <span className="flex-1" />
        {entry.conversationId === null || entry.messageId === null ? null : (
          <Button
            className="text-xs"
            nativeButton={false}
            render={
              <ChatLink
                to={{
                  kind: "conversation",
                  conversationId: entry.conversationId,
                  threadId: null,
                  messageId: entry.messageId,
                }}
              />
            }
            size="mail"
            variant="quiet"
          >
            <ChatCircleIcon aria-hidden="true" className="size-3.5" />
            View message
          </Button>
        )}
        {href === null ? null : (
          <a
            aria-label={`Download ${fileTitle(entry.file)}`}
            className={cn(
              HEADER_ICON_BUTTON,
              "flex shrink-0 items-center justify-center outline-none focus-visible:outline-2 focus-visible:outline-ring"
            )}
            href={href}
            title="Download"
            {...fileLinkAttributes("download", entry.file.name)}
          >
            <DownloadIcon />
          </a>
        )}
      </header>
      <Stage entry={entry} />
    </section>
  );
}
