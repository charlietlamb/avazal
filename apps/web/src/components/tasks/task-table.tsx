import type { FieldKind, Task, TaskView } from "@avazal/schema/tasks";
import { type DataColumn, DataTable } from "@avazal/ui/components/data-table";
import { ColumnMenu } from "@/components/tasks/column-menu";
import { FieldCell } from "@/components/tasks/field-cell";
import { GroupHeader } from "@/components/tasks/group-header";
import { NewTaskRow } from "@/components/tasks/new-task-row";
import { TitleCell } from "@/components/tasks/title-cell";
import type { AppliedView } from "@/tasks/apply-view";
import { toggleCollapsed, type ViewEdit } from "@/tasks/view-edits";

const WIDTH: Readonly<Record<FieldKind, string>> = {
  Text: "w-60",
  Choice: "w-36",
  Person: "w-44",
  Date: "w-28",
  Number: "w-24",
  Checkbox: "w-28",
  Rating: "w-28",
  Vote: "w-20",
  Link: "w-56",
  Ref: "w-72",
  Unknown: "w-40",
};

export function TaskTable({
  applied,
  canCreate,
  edit,
  label,
  selected,
  view,
}: {
  readonly applied: AppliedView;
  readonly canCreate: boolean;
  readonly edit: (change: ViewEdit) => void;
  readonly label: string;
  readonly selected: string | null;
  readonly view: TaskView;
}) {
  const titleField = applied.fields.find((field) => field.role === "title");
  const columns = applied.fields.map(
    (field): DataColumn<Task> => ({
      id: field.id,
      header: <ColumnMenu edit={edit} field={field} view={view} />,
      className:
        field.role === "title" ? "min-w-100 flex-1" : WIDTH[field.type._tag],
      cell: (task) =>
        field.role === "title" ? (
          <TitleCell field={field} task={task} />
        ) : (
          <FieldCell field={field} task={task} />
        ),
    })
  );
  const [only] = applied.groups;
  const grouped = view.groupBy !== null || applied.groups.length !== 1;
  return (
    <div className="no-scrollbar overflow-x-auto rounded-md border border-border">
      <DataTable
        className="w-max min-w-full"
        columns={columns}
        footer={
          canCreate && titleField !== undefined ? (
            <NewTaskRow titleField={titleField} />
          ) : undefined
        }
        frozen={view.frozen > 0}
        isSelected={(task) => task.id === selected}
        label={label}
        rowKey={(task) => task.id}
        rows={grouped ? undefined : (only?.tasks ?? [])}
        sections={
          grouped
            ? applied.groups.map((group) => ({
                key: group.key ?? "",
                header: (
                  <GroupHeader
                    group={group}
                    onToggle={() => edit(toggleCollapsed(group.key))}
                  />
                ),
                rows: group.collapsed ? [] : group.tasks,
              }))
            : undefined
        }
        variant="grid"
      />
    </div>
  );
}
