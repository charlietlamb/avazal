import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { PANE_CHIP_LOOK, PANE_LOOK } from "@/components/tasks/cells/cell-look";
import { FieldCell } from "@/components/tasks/cells/field-cell";
import { useTasks } from "@/components/tasks/tasks-context";
import { isBlankValue } from "@/tasks/cells/shown-value";

const SECTION_KINDS: ReadonlySet<string> = new Set(["Text", "Ref", "Unknown"]);
const CHIP_ROLES: ReadonlySet<string> = new Set([
  "assignee",
  "due",
  "priority",
  "status",
]);

const isSection = (field: TaskField) => SECTION_KINDS.has(field.type._tag);
const isChip = (field: TaskField) =>
  !isSection(field) && field.role !== null && CHIP_ROLES.has(field.role);

export function TaskPaneFields({ task }: { readonly task: Task }) {
  const { source } = useTasks();
  const fields = source.fields.filter(
    (field) =>
      field.role !== "title" &&
      field.role !== "done" &&
      (field.editable ||
        (task.values[field.id] !== undefined &&
          !isBlankValue(field, task.values[field.id])))
  );
  const chips = fields.filter(isChip);
  const properties = fields.filter(
    (field) => !(isChip(field) || isSection(field))
  );
  const sections = fields
    .filter(isSection)
    .toSorted(
      (left, right) =>
        Number(left.type._tag === "Ref") - Number(right.type._tag === "Ref")
    );
  return (
    <div
      className="flex shrink-0 flex-col gap-2 px-5 pb-4"
      data-design="todo-pane-fields"
    >
      {chips.length === 0 ? null : (
        <dl className="flex flex-wrap gap-1.5" data-design="todo-pane-chips">
          {chips.map((field) => (
            <div
              className="flex min-w-0 max-w-full"
              data-design="todo-pane-field"
              key={field.id}
            >
              <dt className="sr-only">{field.name}</dt>
              <dd className="flex min-w-0 max-w-full">
                <FieldCell field={field} look={PANE_CHIP_LOOK} task={task} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {properties.length === 0 ? null : (
        <dl
          className="flex flex-col gap-0.5 pt-2"
          data-design="todo-pane-properties"
        >
          {properties.map((field) => (
            <div
              className="grid min-h-7 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3"
              data-design="todo-pane-field"
              key={field.id}
            >
              <dt
                className="truncate text-ink-faint text-xs leading-4"
                title={field.name}
              >
                {field.name}
              </dt>
              <dd className="flex min-w-0">
                <FieldCell field={field} look={PANE_LOOK} task={task} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {sections.length === 0 ? null : (
        <dl className="flex flex-col gap-1">
          {sections.map((field) => (
            <div
              className="flex flex-col gap-0.5 pt-2"
              data-design="todo-pane-field"
              key={field.id}
            >
              <dt className="truncate font-medium text-ink-faint text-xs leading-4">
                {field.name}
              </dt>
              <dd className="flex min-w-0 [&>*]:min-h-7 [&>*]:py-1">
                <FieldCell field={field} look={PANE_LOOK} task={task} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
