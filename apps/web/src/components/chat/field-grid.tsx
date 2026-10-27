import type { RichText } from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { RichTextView } from "@/components/chat/rich-text";

interface GridField {
  readonly label: string | null;
  readonly value: RichText;
  readonly wide: boolean;
}

const SIZE = {
  block: {
    grid: "gap-x-8 gap-y-3",
    column: "w-70",
    value: "text-ink text-sm leading-5",
  },
  card: {
    grid: "gap-x-6 gap-y-2",
    column: "w-35",
    value: "text-ink-body text-label leading-4.5",
  },
} as const;

type FieldGridSize = keyof typeof SIZE;

function Field({
  field,
  size,
}: {
  readonly field: GridField;
  readonly size: FieldGridSize;
}) {
  return (
    <div
      className={cn(
        "flex max-w-full flex-col gap-0.5",
        field.wide ? "w-full" : cn("shrink-0", SIZE[size].column)
      )}
    >
      {field.label === null ? null : (
        <span className="font-medium text-ink-faint text-xs">
          {field.label}
        </span>
      )}
      <RichTextView
        className={cn("tabular-nums", SIZE[size].value)}
        content={field.value}
      />
    </div>
  );
}

export function FieldGrid({
  fields,
  size,
}: {
  readonly fields: readonly GridField[];
  readonly size: FieldGridSize;
}) {
  return (
    <div className={cn("flex flex-wrap", SIZE[size].grid)}>
      {fields.map((field, index) => (
        <Field field={field} key={`field:${index}`} size={size} />
      ))}
    </div>
  );
}
