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

const BODY =
  "flex h-full min-w-0 items-center gap-1.5 rounded-sm pr-2 pl-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/30";

function ChipBody({
  children,
  href,
  name,
}: {
  readonly children: ReactNode;
  readonly href: string | null;
  readonly name: string;
}) {
  return href === null ? (
    <span className={BODY}>{children}</span>
  ) : (
    <a className={BODY} href={href} {...fileLinkAttributes("open", name)}>
      {children}
    </a>
  );
}

export function FileChip({ file }: { readonly file: ChatFile }) {
  const { withFiles, workspaceId } = useChatDirectory();
  const name = file.title ?? file.name;
  const extension = fileExtension(file.name) || (file.fileType ?? "");
  const { icon: Glyph, tone } = fileKindOf(extension);
  const download =
    withFiles && workspaceId !== null
      ? fileUrl(workspaceId, file.id, "full")
      : null;
  const size = file.size === null ? null : formatSize(file.size);
  return (
    <span
      className="group/file relative inline-flex h-6 max-w-full shrink-0 items-center self-start rounded-sm bg-alpha-4 ring-1 ring-border-subtle ring-inset transition-colors focus-within:bg-alpha-8 focus-within:ring-line-strong hover:bg-alpha-8 hover:ring-line-strong"
      data-file-chip=""
      title={size === null ? name : `${name} · ${size}`}
    >
      <ChipBody href={download} name={file.name}>
        <Glyph className={cn("size-3.25 shrink-0", tone)} weight="bold" />
        <span className="max-w-50 truncate font-medium text-ink-menu text-xs group-focus-within/file:text-ink group-hover/file:text-ink">
          {name}
        </span>
        {size === null && download === null ? null : (
          <span
            className={cn(
              "shrink-0 text-ink-subtle text-xs tabular-nums",
              download !== null &&
                "min-w-9 group-focus-within/file:invisible group-hover/file:invisible"
            )}
          >
            {size}
          </span>
        )}
      </ChipBody>
      {download === null ? null : (
        <a
          aria-label={`Download ${file.name}`}
          className="invisible absolute top-0.75 right-1 flex h-4.5 w-10 items-center justify-center rounded-tile text-ink-menu outline-none hover:bg-alpha-8 focus-visible:visible focus-visible:ring-2 focus-visible:ring-ring/30 group-focus-within/file:visible group-hover/file:visible [&_svg]:size-3"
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
