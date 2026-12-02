import type { ReactElement } from "react";
import { choiceIcon } from "@/components/tasks/cells/field-icon";
import { useChoiceUnavailable } from "@/components/tasks/fields/use-choice-unavailable";
import { FieldTypeMenu } from "@/components/tasks/menus/field-type-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { TODO_FIELD_CHOICES } from "@/tasks/fields/todo-fields";

export function AddFieldMenu({
  anchor,
  onPick,
  trigger,
}: {
  readonly anchor?: () => Element | null;
  readonly onPick?: () => void;
  readonly trigger: ReactElement;
}) {
  const { setFieldEdit } = useTasks("setFieldEdit");
  const unavailable = useChoiceUnavailable();
  return (
    <FieldTypeMenu
      iconOf={choiceIcon}
      onPick={(choice, own) => {
        const at = anchor?.() ?? own;
        onPick?.();
        if (at !== null) {
          setFieldEdit({ _tag: "Create", anchor: at, choice });
        }
      }}
      trigger={trigger}
      types={TODO_FIELD_CHOICES}
      unavailable={unavailable}
    />
  );
}
