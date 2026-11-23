import { EMPTY_VALUE } from "@avazal/schema/tasks/tasks";
import { ChoiceOptionLabel } from "@/components/tasks/cells/choice-option-label";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { PickerMenu } from "@/components/tasks/menus/picker-menu";

export function ChoiceEditor({
  cell,
  design,
  field,
  lane,
  opened,
  save,
  value,
  view,
}: EditorProps) {
  const { type } = field;
  if (type._tag !== "Choice") {
    return null;
  }
  return (
    <PickerMenu
      cell={cell}
      defaultOpen={opened}
      design={design}
      lane={lane}
      multi={type.multi}
      onChange={(ids) =>
        save(ids.length === 0 ? EMPTY_VALUE : { _tag: "Choices", ids })
      }
      options={type.options.map((option) => ({
        id: option.id,
        label: <ChoiceOptionLabel option={option} type={type} />,
        text: option.label,
      }))}
      selected={value._tag === "Choices" ? value.ids : []}
    >
      {view}
    </PickerMenu>
  );
}
