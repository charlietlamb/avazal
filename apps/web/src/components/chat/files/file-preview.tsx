import { formatSize } from "@avazal/schema/attachment";
import type { FileEntry } from "@avazal/schema/chat-surfaces";
import { Button } from "@avazal/ui/components/button";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon, ChatCircleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { panelSearch } from "@/chat/chat-view";
import {
  fileDay,
  fileKindLabel,
  fileTitle,
  isImageFile,
  isPdfFile,
  isVideoFile,
} from "@/chat/file-kinds";
import { fileLinkAttributes } from "@/chat/file-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { DownloadIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { CodeText } from "@/components/chat/code-text";
import { FileKindIcon } from "@/components/chat/files/file-kind-icon";
import type { FileLabels } from "@/components/chat/files/use-file-labels";
import { FileImage, useFileHref } from "@/components/chat/surfaces/file-image";
import { useFileText } from "@/components/chat/use-file-text";
import { HEADER_ICON_BUTTON } from "@/documents/document-header-actions";

const TEXT_LIMIT = 512 * 1024;
const PLAIN_TYPES: ReadonlySet<string> = new Set(["text", "post", "auto"]);

const isTextFile = (entry: FileEntry) =>
  (entry.kind === "snippets" || entry.file.mimeType?.startsWith("text/")) &&
  (entry.file.size ?? 0) <= TEXT_LIMIT;

function TextPreview({ entry }: { readonly entry: FileEntry }) {
  const { text } = useFileText(entry.file);
  const language =
    entry.file.fileType === null || PLAIN_TYPES.has(entry.file.fileType)
      ? null
      : entry.file.fileType;
  if (text.isError) {
    return <NoPreview entry={entry} failed />;
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto px-10 py-8">
      <CodeText code={text.data ?? ""} language={language} />
    </div>
  );
}

const failedCopy = (failed: boolean) =>
  failed
    ? "This preview couldn't load. You can still download the file."
    : "There's no preview for this file type.";

function NoPreview({
  entry,
  failed = false,
}: {
  readonly entry: FileEntry;
  readonly failed?: boolean;
}) {
  const opens = entry.kind === "canvases" || entry.kind === "lists";
  return (
    <EmptyState variant="surface">
      <EmptyState.Icon>
        <FileKindIcon file={entry.file} />
      </EmptyState.Icon>
      <EmptyState.Title>{fileTitle(entry.file)}</EmptyState.Title>
      <EmptyState.Description>
        {opens
          ? `Open this ${entry.kind === "canvases" ? "canvas" : "list"} in its own tab.`
          : failedCopy(failed)}
      </EmptyState.Description>
      {opens ? (
        <EmptyState.Actions>
          <Button
            nativeButton={false}
            render={
              <Link
                search={panelSearch(
                  entry.kind === "canvases"
                    ? { kind: "canvas", fileId: entry.file.id }
                    : { kind: "list", fileId: entry.file.id }
                )}
                to="."
              />
            }
            size="mail"
            variant="line"
          >
            Open {entry.kind === "canvases" ? "canvas" : "list"}
          </Button>
        </EmptyState.Actions>
      ) : null}
    </EmptyState>
  );
}

function Stage({ entry }: { readonly entry: FileEntry }) {
  const href = useFileHref()(entry.file, "full");
  if (isImageFile(entry.file)) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center px-10 pt-8 pb-10">
        <FileImage
          className="rounded-sm"
          file={entry.file}
          fit="contain"
          variant="full"
        />
      </div>
    );
  }
  if (isVideoFile(entry.file) && href !== null) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center px-10 pt-8 pb-10">
        <video
          aria-label={fileTitle(entry.file)}
          className="max-h-full max-w-full rounded-sm"
          controls
          playsInline
          preload="metadata"
          src={href}
        >
          <track kind="captions" />
        </video>
      </div>
    );
  }
  if (isPdfFile(entry.file) && href !== null) {
    return (
      <object
        aria-label={fileTitle(entry.file)}
        className="flex min-h-0 w-full flex-1 flex-col"
        data={`${href}#view=FitH`}
        type="application/pdf"
      >
        <NoPreview entry={entry} failed />
      </object>
    );
  }
  if (isTextFile(entry)) {
    return <TextPreview entry={entry} />;
  }
  return <NoPreview entry={entry} />;
}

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
