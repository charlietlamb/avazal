import type { TaskField } from "@avazal/schema/tasks/tasks";
import { Pill } from "@avazal/ui/components/pill/pill";
import { PlusGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";
import { AddFieldMenu } from "@/components/tasks/fields/add-field-menu";
import { AvazalMark } from "@/components/tasks/fields/avazal-mark";
import { useFieldToggle } from "@/components/tasks/fields/use-field-toggle";
import { useTasks } from "@/components/tasks/tasks-context";
import { listEditable } from "@/tasks/fields/todo-fields";

export function DisplayProperties({
  anchor,
  dropped,
  fields,
  onAddField,
}: {
  readonly anchor: () => Element | null;
  readonly dropped: readonly TaskField[];
  readonly fields: readonly TaskField[];
  readonly onAddField: () => void;
}) {
  const { source, view } = useTasks("source", "view");
  const toggle = useFieldToggle();
  return (
    <div className="px-2 pb-2" data-design="todo-properties">
      <p className="flex h-7 items-center font-medium text-ink-faint text-xs">
        Properties
      </p>
      <div className="flex flex-wrap gap-1.5">
        {fields.map((field) => {
          const shown = !view.hidden.includes(field.id);
          const noRoom = shown && dropped.includes(field);
          return (
            <Pill
              className={cn(
                "h-6 gap-1.25 px-2",
                !(shown && !noRoom) && "text-ink-faint"
              )}
              key={field.id}
              on={shown}
              onClick={() => toggle(field, !shown)}
              title={noRoom ? "No room at this width" : undefined}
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
              <button
                className="flex h-6 items-center gap-1 rounded-md bg-alpha-4 px-2 font-medium text-ink-muted text-xs outline-none hover:bg-alpha-8 hover:text-ink focus-visible:bg-alpha-8 data-popup-open:bg-alpha-8 [&_svg]:size-2.5"
                data-design="todo-properties-add-field"
                type="button"
              >
                <PlusGlyph />
                Add field
              </button>
            }
          />
        ) : null}
      </div>
    </div>
  );
}
