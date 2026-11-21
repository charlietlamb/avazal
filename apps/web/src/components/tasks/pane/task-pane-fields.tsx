import type { Task } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { PANE_LOOK } from "@/components/tasks/cells/cell-look";
import { FieldCell } from "@/components/tasks/cells/field-cell";
import { useTasks } from "@/components/tasks/tasks-context";

export function TaskPaneFields({ task }: { readonly task: Task }) {
  const { source } = useTasks();
  const fields = source.fields.filter(
    (field) =>
      field.role !== "title" &&
      field.role !== "done" &&
      field.type._tag !== "Ref"
  );
  return (
    <dl
      className="flex shrink-0 flex-col px-5 pb-3"
      data-design="todo-pane-fields"
    >
      {fields.map((field) => {
        const wraps = field.type._tag === "Text";
        return (
          <div
            className={cn(
              "flex min-h-8",
              wraps ? "items-start py-1.5" : "items-center"
            )}
            data-design="todo-pane-field"
            key={field.id}
          >
            <dt className="w-26 shrink-0 truncate text-ink-faint text-label leading-4.5">
              {field.name}
            </dt>
            <dd className={cn("flex min-w-0 flex-1", wraps && "[&>*]:min-h-0")}>
              <FieldCell field={field} look={PANE_LOOK} task={task} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function TaskPaneSource({ task }: { readonly task: Task }) {
  const { source } = useTasks();
  const fields = source.fields.filter(({ type }) => type._tag === "Ref");
  return fields.length === 0 ? null : (
    <section
      aria-label="Source messages"
      className="flex flex-col gap-3 px-5 pb-4"
    >
      {fields.map((field) => (
        <FieldCell field={field} key={field.id} look={PANE_LOOK} task={task} />
      ))}
    </section>
  );
}
