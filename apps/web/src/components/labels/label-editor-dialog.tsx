import type { SmartLabel } from "@avazal/schema/mail-ai";
import { Dialog, DialogContent } from "@avazal/ui/components/ui/dialog";
import { closeOnDismiss } from "@avazal/ui/lib/dismiss";
import { LabelEditor } from "@/components/labels/label-editor";
import { LabelEditorPlaceholder } from "@/components/labels/label-editor-placeholder";
import { labelEditorMode } from "@/labels/label-editor-mode";
import { labelSaveError } from "@/labels/label-save-error";
import type {
  LabelEditTarget,
  LabelSettingsActions,
  PreviewResult,
} from "@/labels/label-settings-state";
import { useLabelSave } from "@/labels/use-label-save";
import { nextLabelColor } from "@/mail/label-colors";

export function LabelEditorDialog({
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
  const close = () => {
    saving.reset();
    actions.edit(null);
  };
  return (
    <Dialog onOpenChange={closeOnDismiss(close)} open={editing !== null}>
      <DialogContent
        className="max-h-[calc(100svh-4rem)] gap-0 overflow-y-auto p-0 sm:max-w-[560px]"
        showCloseButton={false}
      >
        {mode.kind === "placeholder" ? (
          <LabelEditorPlaceholder onClose={close} reason={mode.reason} />
        ) : (
          <LabelEditor
            actions={actions}
            defaultColor={nextLabelColor(labels)}
            initialPreview={initialPreview}
            key={label?.id ?? "new"}
            label={label}
            onCancel={close}
            onSave={(input) => saving.save(label?.id ?? "new", input)}
            saveError={labelSaveError(saving.error)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
