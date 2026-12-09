import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { TriggerComposer } from "@/components/triggers/compose/trigger-composer";
import { TriggerScopeField } from "@/components/triggers/compose/trigger-scope-field";
import { valuesOf } from "@/triggers/trigger-draft";
import type { Trigger } from "@/triggers/trigger-model";
import { useTriggerFeature } from "@/triggers/triggers-backend";
import { useTriggerCompose } from "@/triggers/use-trigger-compose";

interface TriggerDialogProps {
  readonly linked?: string;
  readonly onClose: () => void;
  readonly trigger: Trigger | null;
}

function TriggerDialogBody({ linked, onClose, trigger }: TriggerDialogProps) {
  const compose = useTriggerCompose({
    id: trigger?.id ?? null,
    linked: trigger === null ? (linked ?? "") : undefined,
    onSaved: onClose,
    ownerId: trigger?.ownerId ?? null,
    values: trigger === null ? null : valuesOf(trigger),
  });
  const { actions, meta, state } = compose;
  const scoped = useTriggerFeature("team");
  return (
    <>
      {scoped ? (
        <TriggerScopeField
          onChange={actions.scope}
          readOnly={meta.editing}
          scope={state.scope}
        />
      ) : null}
      <TriggerComposer compose={compose} variant="well" />
      <DialogFooter
        disabled={!state.ready}
        label={meta.editing ? "Save" : "Create trigger"}
        onConfirm={actions.submit}
        pending={state.saving}
        pendingLabel={meta.editing ? "Saving…" : "Creating…"}
        wide
      />
    </>
  );
}

export function TriggerDialog({
  open,
  ...props
}: TriggerDialogProps & { readonly open: boolean }) {
  return (
    <DialogPanel
      data-design="trigger-dialog"
      onClose={props.onClose}
      open={open}
      title={props.trigger === null ? "New trigger" : "Edit trigger"}
      width="wide"
    >
      <TriggerDialogBody {...props} />
    </DialogPanel>
  );
}
