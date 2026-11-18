import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { FieldGrid } from "@avazal/ui/components/field-grid/field-grid";
import type { FieldGridSize } from "@avazal/ui/lib/styles/field-grid-styles";
import { RichTextView } from "@/components/chat/rich-text";

interface GridField {
  readonly label: string | null;
  readonly value: RichText;
  readonly wide: boolean;
}

export function RichFieldGrid({
  className,
  fields,
  size,
}: {
  readonly className?: string;
  readonly fields: readonly GridField[];
  readonly size: FieldGridSize;
}) {
  return (
    <FieldGrid className={className} size={size}>
      {fields.map((field, index) => (
        <FieldGrid.Field
          key={`field:${index}`}
          span={field.wide ? "full" : "column"}
        >
          {field.label === null ? null : (
            <FieldGrid.Label>{field.label}</FieldGrid.Label>
          )}
          <FieldGrid.Value render={<RichTextView content={field.value} />} />
        </FieldGrid.Field>
      ))}
    </FieldGrid>
  );
}
