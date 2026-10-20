import type { SmartLabel } from "@avazal/schema/mail-ai";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { Dialog, DialogContent } from "@avazal/ui/components/ui/dialog";
import { closeOnDismiss } from "@avazal/ui/lib/dismiss";
import { useRef, useState } from "react";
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
  const dirty = useRef(false);
  const [discarding, setDiscarding] = useState(false);
  const close = () => {
    dirty.current = false;
    saving.reset();
    actions.edit(null);
  };
  const dismiss = () => {
    if (dirty.current) {
      setDiscarding(true);
      return;
    }
    close();
  };
  return (
    <>
      <Dialog onOpenChange={closeOnDismiss(dismiss)} open={editing !== null}>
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
              onDirtyChange={(next) => {
                dirty.current = next;
              }}
              onSave={(input) => saving.save(label?.id ?? "new", input)}
              saveError={labelSaveError(saving.error)}
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        confirmLabel="Discard"
        description="Your changes to this label aren't saved."
        destructive
        onClose={() => setDiscarding(false)}
        onConfirm={close}
        open={discarding}
        title="Discard changes?"
      />
    </>
  );
}
