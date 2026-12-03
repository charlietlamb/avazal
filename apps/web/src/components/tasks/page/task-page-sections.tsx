import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { PANE_LOOK } from "@/components/tasks/cells/cell-look";
import { FieldCell } from "@/components/tasks/cells/field-cell";
import { TaskFilesContext } from "@/components/tasks/files/task-files-context";
import { useTaskFiles } from "@/components/tasks/files/use-task-files";
import { TaskPageMessage } from "@/components/tasks/page/task-page-message";
import {
  fieldGroups,
  SectionField,
} from "@/components/tasks/pane/task-pane-fields";
import { useTasks } from "@/components/tasks/tasks-context";
import { isBlankValue } from "@/tasks/cells/shown-value";

const messageRefOf = (field: TaskField, task: Task) => {
  const value = task.values[field.id];
  const first = value?._tag === "Refs" ? value.refs[0] : undefined;
  return field.type._tag === "Ref" && first?.kind === "message" ? first : null;
};

export function TaskPageSections({ task }: { readonly task: Task }) {
  const { source } = useTasks("source");
  const files = useTaskFiles(task);
  const { sections } = fieldGroups(source.fields, task);
  const description = sections.find(
    (field) =>
      field.type._tag === "Text" && !isBlankValue(field, task.values[field.id])
  );
  return (
    <TaskFilesContext
      value={{ add: files.add, intoText: files.field?.type._tag === "Text" }}
    >
      {description ? (
        <div
          className="-my-1 flex [&_.text-label]:text-message [&_.text-label]:leading-5.5"
          data-design="todo-page-description"
        >
          <FieldCell field={description} look={PANE_LOOK} task={task} />
        </div>
      ) : null}
      {sections
        .filter((field) => field !== description)
        .map((field) => {
          const message = messageRefOf(field, task);
          return message ? (
            <TaskPageMessage
              key={field.id}
              name={field.name}
              refValue={message}
            />
          ) : (
            <section
              aria-label={field.name}
              className="flex flex-col gap-1"
              data-design="todo-page-section"
              key={field.id}
            >
              <h3 className="flex h-8 items-center font-medium text-ink-muted text-xs leading-4">
                {field.name}
              </h3>
              <div className="flex min-w-0">
                <SectionField field={field} files={files} task={task} />
              </div>
            </section>
          );
        })}
    </TaskFilesContext>
  );
}
