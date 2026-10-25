import type { Unfurl } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import {
  ATTACHMENT_CARD,
  AttachmentSource,
} from "@/components/chat/attachment-source";
import { MediaPreview } from "@/components/chat/block-media";

export function UnfurlCard({
  unfurl,
}: {
  readonly unfurl: typeof Unfurl.Type;
}) {
  const thumb = unfurl.imageUrl === null ? (unfurl.thumbUrl ?? null) : null;
  return (
    <a
      className={cn(
        ATTACHMENT_CARD,
        "hover:bg-alpha-4",
        thumb !== null && "flex-row gap-3"
      )}
      href={unfurl.url}
      rel="noreferrer"
      target="_blank"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        {unfurl.service === null ? null : (
          <AttachmentSource
            iconUrl={unfurl.serviceIconUrl}
            label={unfurl.service}
          />
        )}
        {unfurl.title === null ? null : (
          <span className="font-medium text-ink text-label">
            {unfurl.title}
          </span>
        )}
        {unfurl.text === null ? null : (
          <span className="text-ink-muted text-xs leading-4.5">
            {unfurl.text}
          </span>
        )}
        {unfurl.imageUrl === null ? null : (
          <MediaPreview
            alt={unfurl.title ?? ""}
            className="h-57"
            play={unfurl.video === true}
            url={unfurl.imageUrl}
          />
        )}
      </span>
      {thumb === null ? null : (
        <img
          alt=""
          className="size-16 shrink-0 rounded-sm object-cover ring-1 ring-border"
          height={64}
          loading="lazy"
          src={thumb}
          width={64}
        />
      )}
    </a>
  );
}
