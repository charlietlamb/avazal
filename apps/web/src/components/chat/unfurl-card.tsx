import type { Unfurl } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import {
  ATTACHMENT_CARD,
  AttachmentSource,
  CARD_MEDIA,
  CARD_TEXT,
  CARD_TITLE,
} from "@/components/chat/attachment-source";
import { MediaPreview } from "@/components/chat/media-preview";
import { ThumbImage } from "@/components/chat/thumb-image";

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
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        {unfurl.service === null ? null : (
          <AttachmentSource
            iconUrl={unfurl.serviceIconUrl}
            label={unfurl.service}
          />
        )}
        {unfurl.title === null ? null : (
          <span className={CARD_TITLE}>{unfurl.title}</span>
        )}
        {unfurl.text === null ? null : (
          <span className={CARD_TEXT}>{unfurl.text}</span>
        )}
        {unfurl.imageUrl === null ? null : (
          <MediaPreview
            alt={unfurl.title ?? ""}
            className={CARD_MEDIA}
            play={unfurl.video === true}
            url={unfurl.imageUrl}
          />
        )}
      </span>
      {thumb === null ? null : <ThumbImage src={thumb} />}
    </a>
  );
}
