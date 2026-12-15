import type { TaskField } from "@avazal/schema/tasks/tasks";
import { Pill } from "@avazal/ui/components/pill/pill";
import { cn } from "@avazal/ui/lib/utils";
import { AddFieldButton } from "@/components/tasks/fields/add-field-button";
import { AddFieldMenu } from "@/components/tasks/fields/add-field-menu";
import { AvazalMark } from "@/components/tasks/fields/avazal-mark";
import { useFieldToggle } from "@/components/tasks/fields/use-field-toggle";
import { useTasks } from "@/components/tasks/tasks-context";
import { listEditable } from "@/tasks/fields/todo-fields";

export function DisplayProperties({
  anchor,
  fields,
  onAddField,
}: {
  readonly anchor: () => Element | null;
  readonly fields: readonly TaskField[];
  readonly onAddField: () => void;
}) {
  const { source, view } = useTasks("source", "view");
  const toggle = useFieldToggle();
  const hidden = new Set(view.hidden);
  return (
    <div className="px-2 pb-2" data-design="todo-properties">
      <p className="flex h-7 items-center font-medium text-ink-faint text-xs">
        Properties
      </p>
      <div className="flex flex-wrap gap-1.5">
        {fields.map((field) => {
          const shown = !hidden.has(field.id);
          return (
            <Pill
              className={cn("h-6 gap-1.25 px-2", !shown && "text-ink-faint")}
              key={field.id}
              on={shown}
              onClick={() => toggle(field, !shown)}
              variant="toggle"
            >
              {field.name}
              <AvazalMark field={field} />
            </Pill>
          );
        })}
        {listEditable(source) ? (
          <AddFieldMenu
            anchor={anchor}
            onPick={onAddField}
            trigger={
              <AddFieldButton
                className="h-6 gap-1 rounded-md font-medium text-xs [&_svg]:size-2.5"
                data-design="todo-properties-add-field"
              />
            }
          />
        ) : null}
      </div>
    </div>
  );
}
