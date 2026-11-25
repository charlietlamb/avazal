import type { Card } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import { cardFields } from "@/chat/app-content/legacy-card-view";
import { LegacyCardMeta } from "@/components/chat/blocks/legacy/legacy-card-meta";
import { LegacyCardSource } from "@/components/chat/blocks/legacy/legacy-card-source";
import { LegacyCardTitle } from "@/components/chat/blocks/legacy/legacy-card-title";
import { RichFieldGrid } from "@/components/chat/blocks/rich-field-grid";
import {
  CARD_MEDIA,
  CARD_SURFACE,
  CARD_TEXT,
} from "@/components/chat/files/attachment-source";
import { MediaPreview } from "@/components/chat/media/media-preview";
import { ThumbImage } from "@/components/chat/media/thumb-image";
import { RichTextView } from "@/components/chat/rich-text";

export function LegacyCard({
  card,
  sender,
}: {
  readonly card: typeof Card.Type;
  readonly sender: string | null;
}) {
  const thumb = card.imageUrl === null ? (card.thumbUrl ?? null) : null;
  const { meta, wide } = cardFields(card);
  return (
    <>
      {card.pretext === null ? null : <RichTextView content={card.pretext} />}
      <div
        className={cn(CARD_SURFACE, "flex-row gap-3 px-3.5 pt-2.5 pb-3")}
        data-app-card=""
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <LegacyCardSource card={card} sender={sender} />
          {card.title === null ? null : (
            <LegacyCardTitle
              color={card.color}
              title={card.title}
              url={card.titleUrl}
            />
          )}
          {card.text === null ? null : (
            <RichTextView className={CARD_TEXT} content={card.text} />
          )}
          <LegacyCardMeta fields={meta} />
          {wide.length === 0 ? null : (
            <RichFieldGrid
              fields={wide.map((field) => ({ ...field, wide: true }))}
              size="card"
            />
          )}
          {card.imageUrl === null ? null : (
            <MediaPreview
              alt={card.title ?? ""}
              className={CARD_MEDIA}
              play={false}
              url={card.imageUrl}
            />
          )}
        </div>
        {thumb === null ? null : <ThumbImage src={thumb} />}
      </div>
    </>
  );
}
