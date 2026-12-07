import type { TaskField } from "@avazal/schema/tasks/tasks";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  choiceOf,
  slackViewNames,
  slackViewOf,
  valueCount,
} from "@/tasks/fields/todo-fields";

const valuesLabel = (count: number) =>
  count === 0
    ? ""
    : ` and copies its ${count} ${count === 1 ? "value" : "values"}`;

function FieldSyncDialog({
  field,
  onClose,
}: {
  readonly field: TaskField;
  readonly onClose: () => void;
}) {
  const { source, syncField, tab } = useTasks("source", "syncField", "tab");
  const values = valueCount(source, field);
  const rows = [
    { label: "In Slack views", value: slackViewNames(source, field) },
    { label: "Afterwards", value: "Edits sync both ways" },
  ].filter((row) => row.value !== "");
  return (
    <DialogPanel
      description={`Adds a ${choiceOf(field.type).label} column called ${field.name} to the ${source.title} list${valuesLabel(values)}. Everyone in the list sees it in Slack.`}
      onClose={onClose}
      title={`Sync ${field.name} to Slack?`}
      width="confirm"
    >
      <dl
        className="inset-ring inset-ring-border flex flex-col divide-y divide-border-subtle rounded-md"
        data-design="field-sync-rows"
      >
        {rows.map((row) => (
          <div
            className="flex h-9 items-center px-3 text-label"
            key={row.label}
          >
            <dt className="w-32 shrink-0 text-ink-faint">{row.label}</dt>
            <dd className="min-w-0 truncate text-ink">{row.value}</dd>
          </div>
        ))}
      </dl>
      <DialogFooter
        label="Sync to Slack"
        onCancel={onClose}
        onConfirm={() => {
          syncField({ field, slackView: slackViewOf(source, tab), values });
          onClose();
        }}
      />
    </DialogPanel>
  );
}

export function FieldSyncConfirmation() {
  const { fieldEdit, setFieldEdit } = useTasks("fieldEdit", "setFieldEdit");
  return (
    <DialogPresence value={fieldEdit?._tag === "Sync" && fieldEdit.field}>
      {(field) => (
        <FieldSyncDialog field={field} onClose={() => setFieldEdit(null)} />
      )}
    </DialogPresence>
  );
}
