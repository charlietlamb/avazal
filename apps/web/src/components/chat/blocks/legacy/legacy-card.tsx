import type { Card } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import { LegacyCardSource } from "@/components/chat/blocks/legacy/legacy-card-source";
import { LegacyCardStats } from "@/components/chat/blocks/legacy/legacy-card-stats";
import { LegacyStatusDot } from "@/components/chat/blocks/legacy/legacy-status-dot";
import {
  ATTACHMENT_CARD,
  CARD_MEDIA,
  CARD_TEXT,
  CARD_TITLE,
} from "@/components/chat/files/attachment-source";
import { MediaPreview } from "@/components/chat/media/media-preview";
import { ThumbImage } from "@/components/chat/media/thumb-image";
import { RichTextView } from "@/components/chat/rich-text";

export function LegacyCard({ card }: { readonly card: typeof Card.Type }) {
  const thumb = card.imageUrl === null ? (card.thumbUrl ?? null) : null;
  const statsColor = card.fields.length > 0 ? card.color : null;
  const titleColor = card.fields.length > 0 ? null : card.color;
  return (
    <>
      {card.pretext === null ? null : <RichTextView content={card.pretext} />}
      <div className={cn(ATTACHMENT_CARD, "flex-row gap-3")}>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <LegacyCardSource card={card} />
          {card.title === null ? null : (
            <span className="flex min-w-0 items-center gap-2">
              {titleColor === null ? null : (
                <LegacyStatusDot color={titleColor} />
              )}
              <a
                className={cn(CARD_TITLE, "min-w-0 hover:underline")}
                href={card.titleUrl ?? undefined}
                rel="noreferrer"
                target="_blank"
              >
                {card.title}
              </a>
            </span>
          )}
          {card.text === null ? null : (
            <RichTextView className={CARD_TEXT} content={card.text} />
          )}
          {card.fields.length === 0 ? null : (
            <LegacyCardStats color={statsColor} fields={card.fields} />
          )}
          {card.imageUrl === null ? null : (
            <MediaPreview
              alt={card.title ?? ""}
              className={CARD_MEDIA}
              play={false}
              url={card.imageUrl}
            />
          )}
        </span>
        {thumb === null ? null : <ThumbImage src={thumb} />}
      </div>
    </>
  );
}
