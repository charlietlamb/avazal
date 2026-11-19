import type { BlockProps } from "@/components/chat/blocks/block-props";
import { RichFieldGrid } from "@/components/chat/blocks/rich-field-grid";

export function FieldsBlock({ block }: BlockProps<"fields">) {
  return (
    <div className="contents" data-app-block="fields">
      <RichFieldGrid
        fields={block.fields.map((field) => ({ ...field, wide: false }))}
        size="block"
      />
    </div>
  );
}
