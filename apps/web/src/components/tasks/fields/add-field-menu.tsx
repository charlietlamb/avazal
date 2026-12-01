import type { ReactElement } from "react";
import { todoKindIcon } from "@/components/tasks/cells/field-icon";
import { FieldTypeMenu } from "@/components/tasks/menus/field-type-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  choiceUnavailable,
  TODO_FIELD_CHOICES,
  type TodoFieldChoice,
} from "@/tasks/fields/todo-fields";

export const choiceIcon = (choice: TodoFieldChoice) =>
  todoKindIcon(choice.kind);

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
      unavailable={choiceUnavailable}
    />
  );
}
