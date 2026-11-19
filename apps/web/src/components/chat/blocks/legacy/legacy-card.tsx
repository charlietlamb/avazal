import type { Card } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import { legacyBlocks, legacyFrame } from "@/chat/app-content/legacy-blocks";
import { AppCard } from "@/components/chat/blocks/app-card";
import {
  LegacyCardSource,
  legacyFooter,
} from "@/components/chat/blocks/legacy/legacy-card-source";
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
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function LegacyCard({ card }: { readonly card: typeof Card.Type }) {
  const { now } = useChatDirectory();
  const thumb = card.imageUrl === null ? (card.thumbUrl ?? null) : null;
  const pretext =
    card.pretext === null ? null : <RichTextView content={card.pretext} />;
  if (card.fields.length > 0) {
    return (
      <>
        {pretext}
        <AppCard
          blocks={legacyBlocks(card, legacyFooter(card, now))}
          frame={legacyFrame(card)}
        />
      </>
    );
  }
  return (
    <>
      {pretext}
      <div className={cn(ATTACHMENT_CARD, "flex-row gap-3")}>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <LegacyCardSource card={card} />
          {card.title === null ? null : (
            <span className="flex min-w-0 items-center gap-2">
              {card.color === null ? null : (
                <LegacyStatusDot color={card.color} />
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
