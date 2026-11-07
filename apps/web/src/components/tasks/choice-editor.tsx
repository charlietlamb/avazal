import { EMPTY_VALUE } from "@avazal/schema/tasks/tasks";
import { ChoiceChip } from "@/components/tasks/choice-chip";
import type { EditorProps } from "@/components/tasks/editor-props";
import { PickerMenu } from "@/components/tasks/picker-menu";
import { PriorityBars } from "@/components/tasks/priority-bars";
import { priorityLevel } from "@/tasks/priority-level";

export function ChoiceEditor({
  cell,
  design,
  field,
  lane,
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
      design={design}
      lane={lane}
      multi={type.multi}
      onChange={(ids) =>
        save(ids.length === 0 ? EMPTY_VALUE : { _tag: "Choices", ids })
      }
      options={type.options.map((option) => ({
        id: option.id,
        label:
          type.variant === "priority" ? (
            <span className="flex items-center gap-2">
              <PriorityBars level={priorityLevel(type, option.id)} />
              {option.label}
            </span>
          ) : (
            <ChoiceChip option={option} />
          ),
        text: option.label,
      }))}
      selected={value._tag === "Choices" ? value.ids : []}
    >
      {view}
    </PickerMenu>
  );
}
