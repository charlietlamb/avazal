import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { FileIcon } from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { downloadReceived } from "@/mail/api/attachments-api";
import type { PlacedAttachment } from "@/mail/reader/attachment-groups";
import { attachmentImageQuery } from "@/mail/reader/attachment-image-query";

export function AttachmentImage({
  hiddenCount = 0,
  messageId,
  onShowAll,
  placed: { attachment, index },
}: {
  readonly hiddenCount?: number;
  readonly messageId: string | null;
  readonly onShowAll: () => void;
  readonly placed: PlacedAttachment;
}) {
  const image = useQuery(attachmentImageQuery(messageId, index));
  const download = useMutation({ mutationFn: downloadReceived });
  const covered = hiddenCount > 0;
  const { filename } = attachment;
  return (
    <li className="flex">
      <button
        aria-label={
          covered ? `Show ${hiddenCount} more images` : `Download ${filename}`
        }
        className={cn(
          `relative h-30 w-42 shrink-0 cursor-pointer overflow-hidden rounded-lg bg-alpha-4 outline-none ${FOCUS_RING} disabled:cursor-default`,
          image.isPending && "skeleton-block"
        )}
        data-design="attachment-image"
        disabled={!covered && (messageId === null || download.isPending)}
        onClick={() =>
          covered
            ? onShowAll()
            : messageId && download.mutate({ filename, index, messageId })
        }
        type="button"
      >
        {image.data ? (
          <img
            alt={filename}
            className="size-full object-cover"
            draggable={false}
            height={120}
            src={image.data}
            width={168}
          />
        ) : null}
        {image.isError ? (
          <FileIcon className="m-auto size-4 text-icon" />
        ) : null}
        <span className="absolute inset-0 rounded-[inherit] ring-[0.5px] ring-border ring-inset" />
        {covered ? (
          <span className="absolute inset-0 flex items-center justify-center bg-black/64 font-semibold text-lg text-media-ink leading-6">
            +{hiddenCount}
          </span>
        ) : null}
      </button>
    </li>
  );
}
