import {
  type CardField,
  fieldText,
  fieldValue,
} from "@/components/chat/legacy-card-fields";
import { StatusDot } from "@/components/chat/legacy-status-dot";
import { RichTextView } from "@/components/chat/rich-text";

export function Stats({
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
