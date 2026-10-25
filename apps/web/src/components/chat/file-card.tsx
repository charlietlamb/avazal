import { formatSize } from "@avazal/schema/attachment";
import type { ChatFile } from "@avazal/schema/chat-message";
import { fileLinkAttributes } from "@/chat/file-links";
import { fileUrl } from "@/chat/file-urls";
import { useChatDirectory } from "@/components/chat/chat-context";
import { DownloadIcon } from "@/components/chat/chat-icons";
import { fileExtension } from "@/mail/compose-attachments";

export function FileCard({ file }: { readonly file: ChatFile }) {
  const { withFiles, workspaceId } = useChatDirectory();
  const kind = fileExtension(file.name) || (file.fileType ?? "").toUpperCase();
  const href =
    withFiles && workspaceId !== null
      ? fileUrl(workspaceId, file.id, "full")
      : undefined;
  return (
    <div className="mt-0.5 flex w-90 max-w-full items-center gap-2.5 rounded-md bg-raised px-3 py-2.5 ring-1 ring-border ring-inset">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-chip font-semibold text-4xs text-ink-muted tracking-wide">
        {kind || "FILE"}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-ink text-label leading-4.5">
          {file.title ?? file.name}
        </span>
        <span className="text-ink-subtle text-xs">
          {[kind, file.size === null ? null : formatSize(file.size)]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      {href === undefined ? null : (
        <a
          aria-label={`Download ${file.name}`}
          className="flex size-6 shrink-0 items-center justify-center rounded-sm text-icon hover:bg-alpha-4"
          href={href}
          {...fileLinkAttributes("download", file.name)}
        >
          <DownloadIcon />
        </a>
      )}
    </div>
  );
}
