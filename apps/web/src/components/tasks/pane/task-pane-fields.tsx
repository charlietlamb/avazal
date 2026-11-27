import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import type { ClipboardEvent } from "react";
import { useComposerDropzone } from "@/chat/composer/attachments/use-composer-dropzone";
import { ComposerDropOverlay } from "@/components/chat/composer/attachments/composer-drop-overlay";
import { PANE_CHIP_LOOK, PANE_LOOK } from "@/components/tasks/cells/cell-look";
import { FieldCell } from "@/components/tasks/cells/field-cell";
import { TaskFiles, UploadingFiles } from "@/components/tasks/files/task-files";
import { TaskFilesContext } from "@/components/tasks/files/task-files-context";
import {
  type TaskFiles as Files,
  useTaskFiles,
} from "@/components/tasks/files/use-task-files";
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

function PaneSection({
  field,
  files,
  task,
}: {
  readonly field: TaskField;
  readonly files: Files;
  readonly task: Task;
}) {
  if (field.id !== files.field?.id) {
    return <FieldCell field={field} look={PANE_LOOK} task={task} />;
  }
  if (field.type._tag === "Ref") {
    return <TaskFiles field={field} files={files} task={task} />;
  }
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <FieldCell field={field} look={PANE_LOOK} task={task} />
      <UploadingFiles files={files} />
    </div>
  );
}

export function TaskPaneFields({ task }: { readonly task: Task }) {
  const { source } = useTasks("source");
  const files = useTaskFiles(task);
  const drop = useComposerDropzone(true, files.add, false);
  const paste = (event: ClipboardEvent) => {
    const pasted = [...event.clipboardData.files];
    if (!event.defaultPrevented && pasted.length > 0) {
      event.preventDefault();
      files.add(pasted);
    }
  };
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
    <TaskFilesContext
      value={{ add: files.add, intoText: files.field?.type._tag === "Text" }}
    >
      <div
        className="relative flex shrink-0 flex-col gap-2 px-5 pb-4"
        data-design="todo-pane-fields"
        onPaste={paste}
        ref={drop.ref}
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
                  <PaneSection field={field} files={files} task={task} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        {drop.dragging ? (
          <ComposerDropOverlay
            label={
              files.field === undefined
                ? "This list can't hold files"
                : `Add to ${files.field.name}`
            }
          />
        ) : null}
      </div>
    </TaskFilesContext>
  );
}
