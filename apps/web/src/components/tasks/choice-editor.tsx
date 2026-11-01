import { EMPTY_VALUE } from "@avazal/schema/tasks";
import { ChoiceChip } from "@/components/tasks/choice-chip";
import type { EditorProps } from "@/components/tasks/editor-props";
import { PickerMenu } from "@/components/tasks/picker-menu";

export function ChoiceEditor({ field, save, value, view }: EditorProps) {
  if (field.type._tag !== "Choice") {
    return null;
  }
  return (
    <PickerMenu
      multi={field.type.multi}
      onChange={(ids) =>
        save(ids.length === 0 ? EMPTY_VALUE : { _tag: "Choices", ids })
      }
      options={field.type.options.map((option) => ({
        id: option.id,
        label: <ChoiceChip option={option} />,
      }))}
      selected={value._tag === "Choices" ? value.ids : []}
    >
      {view}
    </PickerMenu>
  );
}
