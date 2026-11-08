import { MAX_SMART_LABELS, type SmartLabel } from "@avazal/schema/mail/ai";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { useStore } from "@tanstack/react-form";
import { LabelEditRow } from "@/components/labels/settings/label-edit-row";
import { LabelList } from "@/components/labels/settings/label-list";
import { LabelRow } from "@/components/labels/settings/label-row";
import { LabelSettingsFrame } from "@/components/labels/settings/label-settings-frame";
import { NewLabelRow } from "@/components/labels/settings/new-label-row";
import { LeaveGuard } from "@/components/settings/forms/leave-guard";
import { labelEditorMode } from "@/labels/label-editor-mode";
import { labelSaveError } from "@/labels/label-save-error";
import type {
  LabelEditTarget,
  LabelSettingsActions,
} from "@/labels/label-settings-state";
import { useLabelForm } from "@/labels/use-label-form";
import { useLabelSave } from "@/labels/use-label-save";
import { nextLabelColor } from "@/mail/label-colors";

export function LabelSettingsEditor({
  actions,
  editing,
  labels,
}: {
  readonly actions: LabelSettingsActions;
  readonly editing: LabelEditTarget | null;
  readonly labels: readonly SmartLabel[];
}) {
  const mode = labelEditorMode(editing, labels);
  const editingLabel = mode.kind === "edit" ? mode.label : null;
  const saving = useLabelSave(actions);
  const form = useLabelForm({
    label: editingLabel,
    defaultColor: nextLabelColor(labels),
    onSave: (input) => saving.save(editingLabel?.id ?? "new", input),
  });
  const changed = useStore(form.store, (state) => !state.isDefaultValue);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const dirty = mode.kind !== "idle" && changed;
  const cancel = () => actions.edit(null);
  const editRow = (label: SmartLabel | null) => (
    <LabelEditRow
      form={form}
      key={label?.id ?? "new"}
      label={label}
      onCancel={cancel}
      onDelete={() =>
        label ? actions.remove(label.id).then(cancel) : Promise.resolve()
      }
      saveError={labelSaveError(saving.error)}
    />
  );
  return (
    <LabelSettingsFrame dirty={dirty} saving={submitting}>
      <LeaveGuard
        blocks={({ current, next }) => current.pathname !== next.pathname}
        description="Your changes to this label aren't saved. Leaving now discards them."
        title="Discard changes?"
        unsaved={dirty && !submitting}
      />
      <LabelList count={labels.length}>
        {labels.length === 0 && mode.kind !== "create" ? (
          <List.Empty variant="inline">
            <EmptyState.Title>No labels yet</EmptyState.Title>
            <EmptyState.Description>
              Labels group mail by what it's about, like investors or customers.
            </EmptyState.Description>
          </List.Empty>
        ) : null}
        {labels.map((label) =>
          label.id === editingLabel?.id ? (
            editRow(label)
          ) : (
            <LabelRow
              key={label.id}
              label={label}
              onEdit={() => actions.edit(label.id)}
            />
          )
        )}
        {mode.kind === "create" ? editRow(null) : null}
        {mode.kind === "create" || labels.length >= MAX_SMART_LABELS ? null : (
          <NewLabelRow onCreate={() => actions.edit("new")} />
        )}
      </LabelList>
    </LabelSettingsFrame>
  );
}
