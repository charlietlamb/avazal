import { formatSize } from "@avazal/schema/mail/content/attachment";
import { ProgressTrack } from "@avazal/ui/components/media/progress-track";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { ComposerAttachment } from "@/chat/composer/editor/composer-state";
import {
  FILE_CARD,
  TILE_TEXT_BUTTON,
} from "@/components/chat/composer/attachments/attachment-styles";
import {
  AlertIcon,
  COMPOSER_FILE_ICONS,
} from "@/components/chat/composer/frame/composer-icons";
import { fileKindOf } from "@/components/chat/files/file-kind";
import { fileExtension } from "@/lib/storage/file-name";

const metaOf = (attachment: ComposerAttachment, extension: string) =>
  [extension.toUpperCase(), formatSize(attachment.size)]
    .filter((part) => part !== "")
    .join(" · ");

function FileMeta({
  attachment,
  extension,
  onRetry,
}: {
  readonly attachment: ComposerAttachment;
  readonly extension: string;
  readonly onRetry: () => void;
}) {
  const upload = attachment.state;
  if (upload._tag === "Failed") {
    return (
      <span className="flex min-w-0 gap-1 text-ink-muted text-xs">
        <span className="truncate">{upload.reason} ·</span>
        <button
          className={cn(TILE_TEXT_BUTTON, "shrink-0 text-ink underline")}
          onClick={onRetry}
          onMouseDown={(event) => event.preventDefault()}
          type="button"
        >
          Retry
        </button>
      </span>
    );
  }
  return (
    <span className="truncate text-ink-muted text-xs tabular-nums">
      {upload._tag === "Uploading"
        ? `${Math.round(upload.progress * 100)}%`
        : metaOf(attachment, extension)}
    </span>
  );
}

export function FileCard({
  attachment,
  children,
  onRetry,
}: {
  readonly attachment: ComposerAttachment;
  readonly children: ReactNode;
  readonly onRetry: () => void;
}) {
  const upload = attachment.state;
  const extension = fileExtension(attachment.name);
  const { icon, tone } = fileKindOf(extension);
  const Glyph = COMPOSER_FILE_ICONS[extension.toUpperCase()] ?? icon;
  return (
    <li
      className={FILE_CARD}
      data-attachment={upload._tag}
      title={attachment.name}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-chip">
        {upload._tag === "Failed" ? (
          <AlertIcon className="size-4 text-destructive" />
        ) : (
          <Glyph className={cn("size-4", tone)} />
        )}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-ink-menu text-xs">
          {attachment.name}
        </span>
        <FileMeta
          attachment={attachment}
          extension={extension}
          onRetry={onRetry}
        />
      </span>
      {upload._tag === "Uploading" ? (
        <ProgressTrack
          className="absolute inset-x-0 bottom-0 h-0.5 bg-alpha-8"
          fillClassName="bg-ink-secondary transition-transform"
          value={upload.progress}
        />
      ) : null}
      {children}
    </li>
  );
}
