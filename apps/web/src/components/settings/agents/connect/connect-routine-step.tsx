import {
  type Connection,
  KEY_MIN_LENGTH,
} from "@avazal/schema/agents/connections/connection";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useStore } from "@tanstack/react-form";
import { useRoutineForm } from "@/agents/use-credential-actions";
import { ConnectHeader } from "@/components/settings/agents/connect/connect-header";

export function ConnectRoutineStep({
  harness,
  onBack,
  onConnected,
}: {
  readonly harness: HarnessId;
  readonly onBack: () => void;
  readonly onConnected: (connection: Connection) => unknown;
}) {
  const { failure, form } = useRoutineForm(onConnected);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const ready = useStore(
    form.store,
    ({ values }) =>
      values.fireUrl.trim() !== "" &&
      values.token.trim().length >= KEY_MIN_LENGTH
  );
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <form
      className="contents"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ConnectHeader
        harness={harness}
        title={routeCopy(harness, "routine").heading}
      >
        Copy the API trigger URL and token from the routine.
      </ConnectHeader>
      <form.AppField name="fireUrl">
        {(field) => (
          <field.TextField
            autoComplete="off"
            label="Routine URL"
            placeholder="https://api.anthropic.com/v1/claude_code/routines/trig_…/fire"
            size="default"
            type="url"
          />
        )}
      </form.AppField>
      <form.AppField name="token">
        {(field) => (
          <field.TextField
            autoComplete="off"
            label="Token"
            placeholder="Paste the routine's token"
            size="default"
            type="password"
          />
        )}
      </form.AppField>
      {failure === null ? null : (
        <DialogFrame.Failure
          reason={failure}
          title="Couldn't connect the routine"
        />
      )}
      <button className="hidden" type="submit" />
      <DialogFooter
        cancelLabel="Back"
        disabled={!ready}
        label="Connect"
        onCancel={onBack}
        onConfirm={submit}
        pending={submitting}
        pendingLabel="Checking…"
      >
        Only you can start runs with it
      </DialogFooter>
    </form>
  );
}
