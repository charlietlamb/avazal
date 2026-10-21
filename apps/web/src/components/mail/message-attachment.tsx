import { formatSize, type ReceivedAttachment } from "@avazal/schema/attachment";
import { cn, SPIN } from "@avazal/ui/lib/utils";
import { FileIcon, SpinnerIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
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
        className="flex h-7.5 max-w-full cursor-pointer items-center gap-2 rounded-sm border-[0.5px] border-ring-line px-2.5 text-left outline-none transition-colors duration-150 hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
        data-design="attachment"
        disabled={messageId === null || download.isPending}
        onClick={() =>
          messageId && download.mutate({ filename, index, messageId })
        }
        type="button"
      >
        {download.isPending ? (
          <SpinnerIcon className={cn("size-3 shrink-0 text-icon", SPIN)} />
        ) : (
          <FileIcon className="size-3 shrink-0 text-icon" />
        )}
        <span
          className="flex min-w-0 text-ink-secondary text-xs leading-4"
          title={filename}
        >
          <span className="truncate">{stem}</span>
          <span className="shrink-0">{extension}</span>
        </span>
        <span className="shrink-0 text-ink-subtle text-xs tabular-nums leading-4">
          {formatSize(size)}
        </span>
      </button>
    </li>
  );
}
