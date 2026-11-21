import type { Task } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { PANE_LOOK } from "@/components/tasks/cells/cell-look";
import { FieldCell } from "@/components/tasks/cells/field-cell";
import { useTasks } from "@/components/tasks/tasks-context";

const TALL = new Set(["Text", "Ref"]);

export function TaskPaneFields({ task }: { readonly task: Task }) {
  const { source } = useTasks();
  const fields = source.fields.filter(
    (field) => field.role !== "title" && field.role !== "done"
  );
  return (
    <dl
      className="flex shrink-0 flex-col px-5 pb-3"
      data-design="todo-pane-fields"
    >
      {fields.map((field) => {
        const tall = TALL.has(field.type._tag);
        return (
          <div
            className={cn(
              "flex min-h-8",
              tall ? "items-start py-1.5" : "items-center"
            )}
            data-design="todo-pane-field"
            key={field.id}
          >
            <dt className="@max-[22rem]/pane:w-22 w-26 shrink-0 truncate pr-2 text-ink-faint text-label leading-4.5">
              {field.name}
            </dt>
            <dd
              className={cn(
                "flex min-w-0 flex-1",
                tall && "[&>*]:-my-1 [&>*]:min-h-0 [&>*]:py-1"
              )}
            >
              <FieldCell field={field} look={PANE_LOOK} task={task} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
