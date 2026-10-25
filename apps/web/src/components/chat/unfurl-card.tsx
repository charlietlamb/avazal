import type { Unfurl } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import {
  ATTACHMENT_CARD,
  AttachmentSource,
} from "@/components/chat/attachment-source";

const PREVIEW_WIDTH = 480;
const PREVIEW_HEIGHT = 252;

export function UnfurlCard({
  unfurl,
}: {
  readonly unfurl: typeof Unfurl.Type;
}) {
  return (
    <a
      className={cn(ATTACHMENT_CARD, "hover:bg-alpha-4")}
      href={unfurl.url}
      rel="noreferrer"
      target="_blank"
    >
      {unfurl.service === null ? null : (
        <AttachmentSource
          iconUrl={unfurl.serviceIconUrl}
          label={unfurl.service}
        />
      )}
      {unfurl.title === null ? null : (
        <span className="font-medium text-ink text-label">{unfurl.title}</span>
      )}
      {unfurl.text === null ? null : (
        <span className="text-ink-muted text-xs leading-4.5">
          {unfurl.text}
        </span>
      )}
      {unfurl.imageUrl === null ? null : (
        <img
          alt=""
          className="mt-2 max-h-60 w-full rounded-sm bg-raised object-cover"
          height={unfurl.imageSize?.height ?? PREVIEW_HEIGHT}
          loading="lazy"
          src={unfurl.imageUrl}
          width={unfurl.imageSize?.width ?? PREVIEW_WIDTH}
        />
      )}
    </a>
  );
}
