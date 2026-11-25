import type { TaskField } from "@avazal/schema/tasks/tasks";
import { Pill } from "@avazal/ui/components/pill/pill";
import { cn } from "@avazal/ui/lib/utils";
import { useTasks } from "@/components/tasks/tasks-context";
import { toggleHidden } from "@/tasks/views/view-edits";

export function DisplayProperties({
  dropped,
  fields,
}: {
  readonly dropped: readonly TaskField[];
  readonly fields: readonly TaskField[];
}) {
  const { edit, view } = useTasks("edit", "view");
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
                "h-6 px-2",
                !(shown && !noRoom) && "text-ink-faint"
              )}
              key={field.id}
              on={shown}
              onClick={() => edit(toggleHidden(field.id))}
              title={noRoom ? "No room at this width" : undefined}
              variant="toggle"
            >
              {field.name}
            </Pill>
          );
        })}
      </div>
    </div>
  );
}
