import type { WorkObjectField } from "@avazal/schema/chat-message";
import { RichTextView } from "@/components/chat/rich-text";
import { ChoiceChip } from "@/components/tasks/choice-chip";

export function WorkObjectFieldValue({
  field,
}: {
  readonly field: WorkObjectField;
}) {
  if (field.value !== null) {
    return <RichTextView className="text-ink text-sm" content={field.value} />;
  }
  return (
    <span className="flex flex-wrap gap-1">
      {field.tags.map((tag) => (
        <ChoiceChip
          key={tag.label}
          option={{
            id: tag.label,
            label: tag.label,
            color: tag.color,
            group: null,
          }}
        />
      ))}
    </span>
  );
}
