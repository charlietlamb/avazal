import type { SmartLabel } from "@avazal/schema/mail-ai";
import { LabelEditor } from "@/components/labels/label-editor";
import { LabelEditorPlaceholder } from "@/components/labels/label-editor-placeholder";
import { LabelList } from "@/components/labels/label-list";
import { labelEditorMode } from "@/labels/label-editor-mode";
import { labelSaveError } from "@/labels/label-save-error";
import type {
  LabelEditTarget,
  LabelSettingsActions,
  PreviewResult,
} from "@/labels/label-settings-state";
import { useLabelSave } from "@/labels/use-label-save";
import { nextLabelColor } from "@/mail/label-colors";

export function LabelSettingsBody({
  actions,
  editing,
  initialPreview,
  labels,
}: {
  readonly actions: LabelSettingsActions;
  readonly editing: LabelEditTarget | null;
  readonly initialPreview: PreviewResult | null;
  readonly labels: readonly SmartLabel[];
}) {
  const saving = useLabelSave(actions);
  const mode = labelEditorMode(editing, labels);
  const label = mode.kind === "edit" ? mode.label : null;
  const target: LabelEditTarget = label?.id ?? "new";
  const select = (next: LabelEditTarget | null) => {
    saving.reset();
    actions.edit(next);
  };
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <LabelList editing={editing} labels={labels} onSelect={select} />
      {mode.kind === "placeholder" ? (
        <LabelEditorPlaceholder reason={mode.reason} />
      ) : (
        <LabelEditor
          actions={actions}
          defaultColor={nextLabelColor(labels)}
          initialPreview={initialPreview}
          key={target}
          label={label}
          onCancel={() => select(null)}
          onSave={(input) => saving.save(target, input)}
          saved={label !== null && saving.savedId === label.id}
          saveError={labelSaveError(saving.error)}
        />
      )}
    </div>
  );
}
