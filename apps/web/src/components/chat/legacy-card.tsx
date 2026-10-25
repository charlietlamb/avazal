import type {
  Card,
  CardField as CardFieldSchema,
} from "@avazal/schema/chat-message";

type CardField = typeof CardFieldSchema.Type;

import type { RichText } from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { chatClock, chatDay } from "@/chat/chat-time";
import {
  ATTACHMENT_CARD,
  AttachmentSource,
} from "@/components/chat/attachment-source";
import { MediaPreview } from "@/components/chat/block-media";
import { useChatDirectory } from "@/components/chat/chat-context";
import { RichTextView } from "@/components/chat/rich-text";

const FIELD_LABEL = "font-semibold text-ink-muted text-xs leading-5";

const fieldValue = (value: CardField["value"]): RichText =>
  typeof value === "string"
    ? {
        blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
      }
    : value;

export function ColorBar({ color }: { readonly color: string | null }) {
  return color === null ? null : (
    <span
      className="absolute inset-y-0 left-0 w-0.75 rounded-l-md"
      style={{ backgroundColor: color }}
    />
  );
}

function Field({ field }: { readonly field: CardField }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className={FIELD_LABEL}>{field.title}</span>
      <RichTextView className="text-ink" content={fieldValue(field.value)} />
    </span>
  );
}

function Fields({ fields }: { readonly fields: readonly CardField[] }) {
  const short = fields.filter((field) => field.short);
  const long = fields.filter((field) => !field.short);
  return (
    <span className="flex flex-col gap-1 pt-1">
      {short.length === 0 ? null : (
        <span className="flex flex-wrap gap-x-7 gap-y-1">
          {short.map((field, index) => (
            <Field field={field} key={`short:${index}`} />
          ))}
        </span>
      )}
      {long.map((field, index) => (
        <Field field={field} key={`long:${index}`} />
      ))}
    </span>
  );
}

function Footer({ card }: { readonly card: typeof Card.Type }) {
  const { now } = useChatDirectory();
  const at = card.at ?? null;
  const stamp = at === null ? null : `${chatDay(at, now)} at ${chatClock(at)}`;
  const text = [card.footer, stamp].filter(Boolean).join(" · ");
  if (text === "") {
    return null;
  }
  return (
    <span className="flex items-center gap-1.5 pt-1 text-ink-subtle text-xs">
      {card.footerIconUrl ? (
        <img
          alt=""
          className="size-3 shrink-0 rounded-xs"
          height={12}
          src={card.footerIconUrl}
          width={12}
        />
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
      <div
        className={cn(
          ATTACHMENT_CARD,
          "relative flex-row gap-3",
          card.color !== null && "pl-3.5"
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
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
          {card.fields.length === 0 ? null : <Fields fields={card.fields} />}
          {card.imageUrl === null ? null : (
            <MediaPreview
              alt={card.title ?? ""}
              className="h-37.5"
              play={false}
              url={card.imageUrl}
            />
          )}
          <Footer card={card} />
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
        <ColorBar color={card.color} />
      </div>
    </>
  );
}
