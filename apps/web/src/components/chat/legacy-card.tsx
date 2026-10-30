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
    <div className={cn(ATTACHMENT_CARD, "flex-row items-start gap-2")}>
      {color === null ? null : <StatusDot className="mt-2" color={color} />}
      <div className="flex min-w-0 flex-1 gap-3">{children}</div>
    </div>
  );
}

function StatusDot({
  className,
  color,
}: {
  readonly className?: string;
  readonly color: string;
}) {
  return (
    <span
      className={cn("size-1.5 shrink-0 rounded-full", className)}
      style={{ backgroundColor: color }}
    />
  );
}

const fieldText = (field: CardField) =>
  typeof field.value === "string" ? field.value : null;

function Source({ card }: { readonly card: typeof Card.Type }) {
  const { now } = useChatDirectory();
  const at = card.at ?? null;
  const stamp = at === null ? null : `${dayLabel(at, now)} at ${clock12(at)}`;
  const rest = [card.footer, stamp].filter(Boolean).join(" · ");
  if (card.authorName === null && rest === "") {
    return null;
  }
  return (
    <span className="flex h-5 min-w-0 items-center gap-1.5 text-label">
      {card.authorIconUrl || card.footerIconUrl ? (
        <SourceIcon
          className="size-3.5 rounded-xs"
          url={card.authorIconUrl ?? card.footerIconUrl ?? null}
        />
      ) : null}
      {card.authorName === null ? null : (
        <span className="shrink-0 text-ink-muted">{card.authorName}</span>
      )}
      {rest === "" ? null : (
        <span className="truncate text-ink-subtle">
          {card.authorName === null ? rest : `· ${rest}`}
        </span>
      )}
    </span>
  );
}

function Stats({
  color,
  fields,
}: {
  readonly color: string | null;
  readonly fields: readonly CardField[];
}) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1.5 text-label leading-4">
      {color === null ? null : <StatusDot color={color} />}
      {fields.map((field, index) => {
        const text = fieldText(field);
        return (
          <span className="flex items-center gap-2" key={`field:${index}`}>
            {index === 0 ? null : <span className="text-ink-subtle">·</span>}
            {field.title === null ? null : (
              <span className="text-ink-faint">{field.title}</span>
            )}
            {text === null ? (
              <RichTextView
                className="text-ink-muted text-label leading-4"
                content={fieldValue(field.value)}
              />
            ) : (
              <span className="text-ink-muted">{text}</span>
            )}
          </span>
        );
      })}
    </span>
  );
}

export function LegacyCard({ card }: { readonly card: typeof Card.Type }) {
  const thumb = card.imageUrl === null ? (card.thumbUrl ?? null) : null;
  const statsColor = card.fields.length > 0 ? card.color : null;
  const titleColor = card.fields.length > 0 ? null : card.color;
  return (
    <>
      {card.pretext === null ? null : <RichTextView content={card.pretext} />}
      <div className={cn(ATTACHMENT_CARD, "flex-row gap-3")}>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Source card={card} />
          {card.title === null ? null : (
            <span className="flex min-w-0 items-center gap-2">
              {titleColor === null ? null : <StatusDot color={titleColor} />}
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
            <Stats color={statsColor} fields={card.fields} />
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
