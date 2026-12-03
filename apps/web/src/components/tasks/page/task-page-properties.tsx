import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { PlusGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { PANE_LOOK } from "@/components/tasks/cells/cell-look";
import { FieldCell } from "@/components/tasks/cells/field-cell";
import { AddFieldMenu } from "@/components/tasks/fields/add-field-menu";
import { fieldGroups } from "@/components/tasks/pane/task-pane-fields";
import { useTasks } from "@/components/tasks/tasks-context";
import { listEditable } from "@/tasks/fields/todo-fields";

const RANK: Readonly<Record<string, number>> = {
  status: 0,
  assignee: 1,
  Agent: 2,
  due: 3,
  priority: 4,
};

const rankOf = (field: TaskField) =>
  RANK[field.role ?? field.type._tag] ?? Object.keys(RANK).length;

export function TaskPageProperties({ task }: { readonly task: Task }) {
  const { source } = useTasks("source");
  const { agents, chips, properties } = fieldGroups(source.fields, task);
  const fields = [...chips, ...agents, ...properties].toSorted(
    (left, right) => rankOf(left) - rankOf(right)
  );
  return (
    <aside
      aria-label="Properties"
      className="flex w-75 shrink-0 flex-col gap-0.5 self-stretch overflow-y-auto border-border border-l p-5"
      data-design="todo-page-properties"
    >
      <h2 className="pt-1 pb-2 font-medium text-ink-muted text-xs leading-4">
        Properties
      </h2>
      <dl className="flex flex-col gap-0.5">
        {fields.map((field) => (
          <div
            className="flex min-h-7 items-center gap-3"
            data-design="todo-page-field"
            key={field.id}
          >
            <dt
              className="w-16 shrink-0 truncate text-ink-faint text-xs leading-4"
              title={field.name}
            >
              {field.name}
            </dt>
            <dd className="flex min-w-0 flex-1 [&_[data-design=choice-chip]]:bg-transparent [&_[data-design=choice-chip]]:px-0 [&_[data-design=choice-chip]]:font-normal [&_[data-design=choice-chip]]:text-label [&_[data-design=choice-chip]]:leading-4.5 [&_[data-design=choice-chip]]:shadow-none">
              <FieldCell field={field} look={PANE_LOOK} task={task} />
            </dd>
          </div>
        ))}
      </dl>
      {listEditable(source) ? (
        <div className="flex pt-1">
          <AddFieldMenu
            trigger={
              <button
                className="flex h-7 items-center gap-1.5 rounded-control bg-alpha-4 px-2 text-ink-muted text-label leading-4.5 outline-none hover:bg-alpha-8 hover:text-ink focus-visible:bg-alpha-8 data-popup-open:bg-alpha-8 [&_svg]:size-3"
                data-design="todo-page-add-field"
                type="button"
              >
                <PlusGlyph />
                Add field
              </button>
            }
          />
        </div>
      ) : null}
    </aside>
  );
}
