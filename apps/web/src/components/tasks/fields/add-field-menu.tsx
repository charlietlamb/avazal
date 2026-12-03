import type { ReactElement } from "react";
import { choiceIcon } from "@/components/tasks/cells/field-icon";
import { useChoiceUnavailable } from "@/components/tasks/fields/use-choice-unavailable";
import { useFieldToggle } from "@/components/tasks/fields/use-field-toggle";
import { FieldTypeMenu } from "@/components/tasks/menus/field-type-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { revealField } from "@/tasks/fields/revealed-field";
import {
  TODO_FIELD_CHOICES,
  type TodoFieldChoice,
} from "@/tasks/fields/todo-fields";

export function AddFieldMenu({
  anchor,
  onPick,
  trigger,
}: {
  readonly anchor?: () => Element | null;
  readonly onPick?: () => void;
  readonly trigger: ReactElement;
}) {
  const { setFieldEdit, source, view } = useTasks(
    "setFieldEdit",
    "source",
    "view"
  );
  const unavailable = useChoiceUnavailable();
  const toggle = useFieldToggle();
  const hidden = new Set(view.hidden);
  const hiddenAgent = source.fields.find(
    (field) => field.type._tag === "Agent" && hidden.has(field.id)
  );
  const showsAgent = (choice: TodoFieldChoice) =>
    hiddenAgent !== undefined && choice.kind === "agent";
  return (
    <FieldTypeMenu
      iconOf={choiceIcon}
      onPick={(choice, own) => {
        const at = anchor?.() ?? own;
        onPick?.();
        if (hiddenAgent !== undefined && showsAgent(choice)) {
          revealField(hiddenAgent.id);
          toggle(hiddenAgent, true);
          return;
        }
        if (at !== null) {
          setFieldEdit({ _tag: "Create", anchor: at, choice });
        }
      }}
      trigger={trigger}
      types={TODO_FIELD_CHOICES.map((choice) =>
        hiddenAgent !== undefined && showsAgent(choice)
          ? { ...choice, label: `Show ${hiddenAgent.name} here` }
          : choice
      )}
      unavailable={(choice) =>
        showsAgent(choice) ? null : unavailable(choice)
      }
    />
  );
}
