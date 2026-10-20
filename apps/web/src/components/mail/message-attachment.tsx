import { formatSize, type ReceivedAttachment } from "@avazal/schema/attachment";
import { cn, SPIN } from "@avazal/ui/lib/utils";
import { DownloadSimpleIcon, SpinnerIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { FileBadge } from "@/components/mail/file-badge";
import { downloadReceived } from "@/mail/attachments-api";

export function MessageAttachment({
  attachment,
  index,
  messageId,
}: {
  readonly attachment: ReceivedAttachment;
  readonly index: number;
  readonly messageId: string | null;
}) {
  const download = useMutation({ mutationFn: downloadReceived });
  const { filename, size } = attachment;
  const dot = filename.lastIndexOf(".");
  const stem = dot > 0 ? filename.slice(0, dot) : filename;
  const extension = dot > 0 ? filename.slice(dot) : "";
  return (
    <li>
      <button
        aria-label={`Download ${filename}, ${formatSize(size)}`}
        className="group/file flex h-11 w-[212px] cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-panel pr-2.5 pl-2.5 text-left outline-none transition-colors duration-150 hover:bg-selected/60 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
        disabled={messageId === null || download.isPending}
        onClick={() =>
          messageId && download.mutate({ filename, index, messageId })
        }
        type="button"
      >
        <FileBadge filename={filename} />
        <span className="min-w-0 flex-1">
          <span
            className="flex text-[13px] text-ink leading-4"
            title={filename}
          >
            <span className="truncate">{stem}</span>
            <span className="shrink-0">{extension}</span>
          </span>
          <span className="block text-[12px] text-ink-muted tabular-nums leading-4">
            {formatSize(size)}
          </span>
        </span>
        {download.isPending ? (
          <SpinnerIcon className={cn("size-3.5 shrink-0 text-icon", SPIN)} />
        ) : (
          <DownloadSimpleIcon className="size-3.5 shrink-0 text-icon opacity-0 transition-opacity duration-150 group-hover/file:opacity-100 group-focus-visible/file:opacity-100" />
        )}
      </button>
    </li>
  );
}
