import type { Card } from "@avazal/schema/chat-message";
import {
  ATTACHMENT_CARD,
  AttachmentSource,
} from "@/components/chat/attachment-source";
import { RichTextView } from "@/components/chat/rich-text";

export function LegacyCard({ card }: { readonly card: typeof Card.Type }) {
  return (
    <div className={ATTACHMENT_CARD}>
      {card.authorName === null ? null : (
        <AttachmentSource
          iconUrl={card.authorIconUrl}
          label={card.authorName}
        />
      )}
      {card.title === null ? null : (
        <a
          className="font-medium text-ink text-label hover:underline"
          href={card.titleUrl ?? undefined}
          rel="noreferrer"
          target="_blank"
        >
          {card.title}
        </a>
      )}
      {card.text === null ? null : (
        <RichTextView
          className="text-ink-muted text-xs leading-4.5"
          content={card.text}
        />
      )}
      {card.fields.length === 0 ? null : (
        <div className="flex flex-wrap gap-x-7 gap-y-1 pt-1">
          {card.fields.map((field, index) => (
            <span
              className="flex items-baseline gap-1.5"
              key={`${field.title}:${index}`}
            >
              <span className="font-semibold text-ink-muted text-xs leading-5">
                {field.title}
              </span>
              <span className="text-ink text-label">{field.value}</span>
            </span>
          ))}
        </div>
      )}
      {card.footer === null ? null : (
        <span className="pt-1 text-ink-subtle text-xs">{card.footer}</span>
      )}
    </div>
  );
}
