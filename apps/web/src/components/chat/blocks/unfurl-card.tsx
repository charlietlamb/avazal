import type { Unfurl } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import {
  AttachmentSource,
  CARD_MEDIA,
  LINK_CARD,
  LINK_TEXT,
  LINK_TITLE,
} from "@/components/chat/files/attachment-source";
import { MediaPreview } from "@/components/chat/media/media-preview";
import { ThumbImage } from "@/components/chat/media/thumb-image";
import { LinkContextMenu } from "@/components/chat/message/link-context-menu";

export function UnfurlCard({
  unfurl,
}: {
  readonly unfurl: typeof Unfurl.Type;
}) {
  const thumb = unfurl.imageUrl === null ? (unfurl.thumbUrl ?? null) : null;
  const bare =
    unfurl.title === null &&
    unfurl.text === null &&
    unfurl.imageUrl === null &&
    thumb === null;
  return (
    <LinkContextMenu className="flex" url={unfurl.url}>
      <a
        className={cn(
          LINK_CARD,
          "in-data-unfurls:w-full hover:bg-alpha-4",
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
              linkUrl={unfurl.url}
            />
          )}
          {unfurl.title === null ? null : (
            <span className={cn(LINK_TITLE, "in-data-unfurls:line-clamp-2")}>
              {unfurl.title}
            </span>
          )}
          {bare ? (
            <span className={cn(LINK_TITLE, "truncate")}>{unfurl.url}</span>
          ) : null}
          {unfurl.text === null ? null : (
            <span className={cn(LINK_TEXT, "in-data-unfurls:line-clamp-3")}>
              {unfurl.text}
            </span>
          )}
          {unfurl.imageUrl === null ? null : (
            <MediaPreview
              alt={unfurl.title ?? ""}
              className={cn(CARD_MEDIA, "in-data-unfurls:mt-auto")}
              key={unfurl.imageUrl}
              play={unfurl.video === true}
              url={unfurl.imageUrl}
            />
          )}
        </span>
        {thumb === null ? null : <ThumbImage key={thumb} src={thumb} />}
      </a>
    </LinkContextMenu>
  );
}
