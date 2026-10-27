import type {
  Card,
  CardField as CardFieldSchema,
} from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { clock12, dayLabel } from "@avazal/ui/lib/time-label";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import {
  ATTACHMENT_CARD,
  CARD_MEDIA,
  CARD_TEXT,
  CARD_TITLE,
  SourceIcon,
} from "@/components/chat/attachment-source";
import { useChatDirectory } from "@/components/chat/chat-context";
import { MediaPreview } from "@/components/chat/media-preview";
import { RichFieldGrid } from "@/components/chat/rich-field-grid";
import { RichTextView } from "@/components/chat/rich-text";
import { ThumbImage } from "@/components/chat/thumb-image";

type CardField = typeof CardFieldSchema.Type;

const fieldValue = (value: CardField["value"]): RichText =>
  typeof value === "string"
    ? {
        blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
      }
    : value;

export function ColorBarCard({
  children,
  color,
}: {
  readonly children: ReactNode;
  readonly color: string | null;
}) {
  return (
    <div className={cn(ATTACHMENT_CARD, "flex-row gap-0 overflow-hidden p-0")}>
      {color === null ? null : (
        <span className="w-0.75 shrink-0" style={{ backgroundColor: color }} />
      )}
      <div className="flex min-w-0 flex-1 gap-3 p-3">{children}</div>
    </div>
  );
}

function Footer({ card }: { readonly card: typeof Card.Type }) {
  const { now } = useChatDirectory();
  const at = card.at ?? null;
  const stamp = at === null ? null : `${dayLabel(at, now)} at ${clock12(at)}`;
  const text = [card.footer, stamp].filter(Boolean).join(" · ");
  if (text === "") {
    return null;
  }
  return (
    <span className="flex items-center gap-1.5 pt-0.5 text-ink-subtle text-xs">
      {card.footerIconUrl ? (
        <SourceIcon className="size-3 rounded-xs" url={card.footerIconUrl} />
      ) : null}
      {text}
    </span>
  );
}

export function LegacyCard({ card }: { readonly card: typeof Card.Type }) {
  const thumb = card.imageUrl === null ? (card.thumbUrl ?? null) : null;
  return (
    <>
      {card.pretext === null ? null : <RichTextView content={card.pretext} />}
      <ColorBarCard color={card.color}>
        <span className="flex min-w-0 flex-1 flex-col gap-2">
          {card.authorName === null ? null : (
            <span className="flex items-center gap-1.5 font-medium text-ink-secondary text-xs">
              <SourceIcon
                className="size-4 rounded-tile"
                url={card.authorIconUrl}
              />
              {card.authorName}
            </span>
          )}
          {card.title === null ? null : (
            <a
              className={cn(CARD_TITLE, "hover:underline")}
              href={card.titleUrl ?? undefined}
              rel="noreferrer"
              target="_blank"
            >
              {card.title}
            </a>
          )}
          {card.text === null ? null : (
            <RichTextView className={CARD_TEXT} content={card.text} />
          )}
          {card.fields.length === 0 ? null : (
            <RichFieldGrid
              fields={card.fields.map((field) => ({
                label: field.title,
                value: fieldValue(field.value),
                wide: !field.short,
              }))}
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
          <Footer card={card} />
        </span>
        {thumb === null ? null : <ThumbImage src={thumb} />}
      </ColorBarCard>
    </>
  );
}
