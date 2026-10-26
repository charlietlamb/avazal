import { formatSize } from "@avazal/schema/attachment";
import type { ChatFile } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { fileLinkAttributes } from "@/chat/file-links";
import { fileUrl } from "@/chat/file-urls";
import { useChatDirectory } from "@/components/chat/chat-context";
import { DownloadIcon } from "@/components/chat/chat-icons";
import { fileKindOf } from "@/components/chat/file-kind";
import { fileExtension } from "@/mail/compose-attachments";

export interface RemoteLink {
  readonly detail: string | null;
  readonly url: string | null;
}

const BODY =
  "flex h-full min-w-0 items-center gap-1.5 rounded-sm pr-2 pl-1.75 outline-none focus-visible:ring-2 focus-visible:ring-ring/30";

function ChipBody({
  children,
  href,
  name,
  remote,
}: {
  readonly children: ReactNode;
  readonly href: string | null;
  readonly name: string;
  readonly remote: boolean;
}) {
  if (href === null) {
    return <span className={BODY}>{children}</span>;
  }
  return remote ? (
    <a className={BODY} href={href} rel="noreferrer" target="_blank">
      {children}
    </a>
  ) : (
    <a className={BODY} href={href} {...fileLinkAttributes("open", name)}>
      {children}
    </a>
  );
}

export function FileChip({
  file,
  remote,
}: {
  readonly file: ChatFile;
  readonly remote?: RemoteLink;
}) {
  const { withFiles, workspaceId } = useChatDirectory();
  const name = file.title ?? file.name;
  const extension = fileExtension(file.name) || (file.fileType ?? "");
  const { icon: Glyph, tone } = fileKindOf(extension);
  const download =
    withFiles && workspaceId !== null && remote === undefined
      ? fileUrl(workspaceId, file.id, "full")
      : null;
  const open = remote === undefined ? download : remote.url;
  const size = file.size === null ? null : formatSize(file.size);
  const detail = remote === undefined ? size : remote.detail;
  return (
    <span
      className="group/file inline-flex h-6 max-w-full shrink-0 items-center self-start rounded-sm bg-alpha-4 ring-1 ring-border-subtle ring-inset transition-colors focus-within:ring-border hover:bg-alpha-8 hover:ring-border"
      data-file-chip=""
      title={detail === null ? name : `${name} · ${detail}`}
    >
      <ChipBody href={open} name={file.name} remote={remote !== undefined}>
        <Glyph className={cn("size-3.25 shrink-0", tone)} weight="bold" />
        <span className="max-w-50 truncate font-medium text-ink-body text-xs">
          {name}
        </span>
        {detail === null ? null : (
          <span
            className={cn(
              "shrink-0 text-ink-subtle text-xs tabular-nums transition-opacity",
              download !== null &&
                "group-focus-within/file:opacity-0 group-hover/file:opacity-0"
            )}
          >
            {detail}
          </span>
        )}
      </ChipBody>
      {download === null ? null : (
        <a
          aria-label={`Download ${file.name}`}
          className="mr-0.5 -ml-6.5 flex size-5 shrink-0 items-center justify-center rounded-tile text-icon opacity-0 outline-none transition-opacity hover:bg-alpha-8 hover:text-ink-secondary focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/30 group-hover/file:opacity-100 [&_svg]:size-3.5"
          href={download}
          {...fileLinkAttributes("download", file.name)}
        >
          <DownloadIcon />
        </a>
      )}
    </span>
  );
}

export function FileChips({ files }: { readonly files: readonly ChatFile[] }) {
  return files.length === 0 ? null : (
    <div className="mt-0.5 flex flex-wrap gap-1.5">
      {files.map((file) => (
        <FileChip file={file} key={file.id} />
      ))}
    </div>
  );
}
