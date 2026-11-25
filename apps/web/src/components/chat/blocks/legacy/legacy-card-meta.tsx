import { Dot } from "@avazal/ui/components/dot";
import type { LegacyField } from "@/chat/app-content/legacy-card-view";
import { RichTextView } from "@/components/chat/rich-text";

export function LegacyCardMeta({
  fields,
}: {
  readonly fields: readonly LegacyField[];
}) {
  if (fields.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-label leading-5">
      {fields.map((field, index) => (
        <span
          className="flex min-w-0 items-center gap-2"
          key={`field:${index}`}
        >
          {index === 0 ? null : <Dot />}
          {field.label === "" ? null : (
            <span className="shrink-0 text-ink-subtle">{field.label}</span>
          )}
          <RichTextView className="text-label" content={field.value} />
        </span>
      ))}
    </div>
  );
}
