import type { BlockProps } from "@/components/chat/blocks/block-props";
import { RichFieldGrid } from "@/components/chat/rich-field-grid";

export function FieldsBlock({ block }: BlockProps<"fields">) {
  return (
    <RichFieldGrid
      fields={block.fields.map((field) => ({ ...field, wide: false }))}
      size="block"
    />
  );
}
