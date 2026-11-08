import type { CardField } from "@avazal/schema/chat/messages/message";
import { LegacyStatusDot } from "@/components/chat/blocks/legacy/legacy-status-dot";
import { RichTextView } from "@/components/chat/rich-text";

export function LegacyCardStats({
  color,
  fields,
}: {
  readonly color: string | null;
  readonly fields: readonly (typeof CardField.Type)[];
}) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1.5 text-label leading-4">
      {color === null ? null : <LegacyStatusDot color={color} />}
      {fields.map((field, index) => (
        <span className="flex items-center gap-2" key={`field:${index}`}>
          {index === 0 ? null : <span className="text-ink-subtle">·</span>}
          {field.title === null ? null : (
            <span className="text-ink-faint">{field.title}</span>
          )}
          {typeof field.value === "string" ? (
            <span className="text-ink-muted">{field.value}</span>
          ) : (
            <RichTextView
              className="text-ink-muted text-label leading-4"
              content={field.value}
            />
          )}
        </span>
      ))}
    </span>
  );
}
