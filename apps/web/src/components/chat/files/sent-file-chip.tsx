import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { formatSize } from "@avazal/schema/mail/content/attachment";
import { FileChip } from "@avazal/ui/components/file-chip/file-chip";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { fileTitle } from "@/chat/media/file-kinds";
import { fileLinkAttributes } from "@/chat/media/file-links";
import { fileUrl } from "@/chat/media/file-urls";
import { DownloadIcon } from "@/components/chat/chat-icons";
import { fileKindOfFile } from "@/components/chat/files/file-kind";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function SentFileChip({ file }: { readonly file: ChatFile }) {
  const { withFiles, workspaceId } = useChatDirectory();
  const name = fileTitle(file);
  const { icon: Glyph, tone } = fileKindOfFile(file);
  const download =
    withFiles && workspaceId !== null
      ? fileUrl(workspaceId, file.id, "full")
      : null;
  const size = file.size === null ? null : formatSize(file.size);
  return (
    <FileChip
      className="focus-within:bg-alpha-8 focus-within:ring-line-strong hover:bg-alpha-8 hover:ring-line-strong"
      title={size === null ? name : `${name} · ${size}`}
    >
      <FileChip.Body
        render={
          download === null ? undefined : (
            <a href={download} {...fileLinkAttributes("open", file.name)} />
          )
        }
      >
        <FileChip.Icon render={<Glyph className={tone} weight="bold" />} />
        <FileChip.Name className="group-focus-within/file:text-ink group-hover/file:text-ink">
          {name}
        </FileChip.Name>
        {size === null && download === null ? null : (
          <FileChip.Meta
            className={cn(
              download !== null &&
                "min-w-9 group-focus-within/file:invisible group-hover/file:invisible"
            )}
          >
            {size}
          </FileChip.Meta>
        )}
      </FileChip.Body>
      {download === null ? null : (
        <a
          aria-label={`Download ${file.name}`}
          className={cn(
            "invisible absolute top-0.75 right-1 flex h-4.5 w-10 items-center justify-center rounded-tile text-ink-menu outline-none hover:bg-alpha-8 focus-visible:visible",
            FOCUS_RING,
            "group-focus-within/file:visible group-hover/file:visible [&_svg]:size-3"
          )}
          href={download}
          {...fileLinkAttributes("download", file.name)}
        >
          <DownloadIcon />
        </a>
      )}
    </FileChip>
  );
}
