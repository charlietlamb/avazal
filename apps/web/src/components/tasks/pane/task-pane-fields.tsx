import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { PlusGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import type { ClipboardEvent } from "react";
import { useComposerDropzone } from "@/chat/composer/attachments/use-composer-dropzone";
import { ComposerDropOverlay } from "@/components/chat/composer/attachments/composer-drop-overlay";
import { PANE_CHIP_LOOK, PANE_LOOK } from "@/components/tasks/cells/cell-look";
import { FieldCell } from "@/components/tasks/cells/field-cell";
import { AddFieldMenu } from "@/components/tasks/fields/add-field-menu";
import { TaskFiles, UploadingFiles } from "@/components/tasks/files/task-files";
import { TaskFilesContext } from "@/components/tasks/files/task-files-context";
import {
  type TaskFiles as Files,
  useTaskFiles,
} from "@/components/tasks/files/use-task-files";
import { TaskPaneAgent } from "@/components/tasks/pane/task-pane-agent";
import { TaskProgressPicker } from "@/components/tasks/pane/task-progress-picker";
import { useTasks } from "@/components/tasks/tasks-context";
import { isBlankValue } from "@/tasks/cells/shown-value";
import { listEditable } from "@/tasks/fields/todo-fields";
import { canShowProgress } from "@/tasks/task-progress";

const SECTION_KINDS: ReadonlySet<string> = new Set(["Text", "Ref", "Unknown"]);
const CHIP_ROLES: ReadonlySet<string> = new Set([
  "assignee",
  "due",
  "priority",
  "status",
]);

const isSection = (field: TaskField) => SECTION_KINDS.has(field.type._tag);
const isAgent = (field: TaskField) => field.type._tag === "Agent";
const isChip = (field: TaskField) =>
  !isSection(field) && field.role !== null && CHIP_ROLES.has(field.role);

export const fieldGroups = (fields: readonly TaskField[], task: Task) => {
  const shown = fields.filter(
    (field) =>
      field.role !== "title" &&
      field.role !== "done" &&
      (field.editable ||
        (task.values[field.id] !== undefined &&
          !isBlankValue(field, task.values[field.id])))
  );
  return {
    agents: shown.filter(isAgent),
    chips: shown.filter(isChip),
    properties: shown.filter(
      (field) => !(isChip(field) || isSection(field) || isAgent(field))
    ),
    sections: shown
      .filter(isSection)
      .toSorted(
        (left, right) =>
          Number(left.type._tag === "Ref") - Number(right.type._tag === "Ref")
      ),
  };
};

export function SectionField({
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
  const { dragging, ref: dropRef } = useComposerDropzone(
    true,
    files.add,
    false
  );
  const paste = (event: ClipboardEvent) => {
    const pasted = [...event.clipboardData.files];
    if (!event.defaultPrevented && pasted.length > 0) {
      event.preventDefault();
      files.add(pasted);
    }
  };
  const { agents, chips, properties, sections } = fieldGroups(
    source.fields,
    task
  );
  const addable = listEditable(source);
  const progressEditable =
    source.progressEditable === true && canShowProgress(task, source.fields);
  return (
    <TaskFilesContext
      value={{ add: files.add, intoText: files.field?.type._tag === "Text" }}
    >
      <div
        className="relative flex shrink-0 flex-col gap-2 px-5 pb-4"
        data-design="todo-pane-fields"
        onPaste={paste}
        ref={dropRef}
      >
        {chips.length === 0 && !addable && !progressEditable ? null : (
          <dl className="flex flex-wrap gap-1.5" data-design="todo-pane-chips">
            {progressEditable ? (
              <div
                className="flex min-w-0 max-w-full"
                data-design="todo-pane-field"
              >
                <dt className="sr-only">Status</dt>
                <dd className="flex min-w-0 max-w-full">
                  <TaskProgressPicker task={task} />
                </dd>
              </div>
            ) : null}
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
            {addable ? (
              <AddFieldMenu
                trigger={
                  <button
                    className="flex h-7 items-center gap-1.5 rounded-control bg-alpha-4 px-2 text-ink-muted text-label leading-4.5 outline-none hover:bg-alpha-8 hover:text-ink focus-visible:bg-alpha-8 data-popup-open:bg-alpha-8 [&_svg]:size-3"
                    data-design="todo-pane-add-field"
                    type="button"
                  >
                    <PlusGlyph />
                    Add field
                  </button>
                }
              />
            ) : null}
          </dl>
        )}
        {agents.map((field) => (
          <TaskPaneAgent field={field} key={field.id} task={task} />
        ))}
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
                  <SectionField field={field} files={files} task={task} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        {dragging ? (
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
