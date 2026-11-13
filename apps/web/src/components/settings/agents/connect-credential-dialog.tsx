import { HARNESS_INFO, recogniseKey } from "@avazal/schema/agents/runs/catalog";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { useStore } from "@tanstack/react-form";
import { useConnectForm } from "@/agents/use-credential-actions";

const KNOWN = "Paste a Capy, Devin or Claude key.";

function ConnectForm({ onClose }: { readonly onClose: () => void }) {
  const { failure, form } = useConnectForm(onClose);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const key = useStore(form.store, (state) => state.values.key.trim());
  const harness = recogniseKey(key);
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
      <form.AppField name="key">
        {(field) => (
          <field.TextField
            autoComplete="off"
            description={
              harness === null
                ? KNOWN
                : `Looks like a ${HARNESS_INFO[harness].name} key.`
            }
            label="API key"
            size="default"
            type="password"
          />
        )}
      </form.AppField>
      <form.Field name="shared">
        {(field) => (
          <label
            className="flex items-center justify-between gap-4 rounded-lg border border-border-subtle px-3 py-2.5"
            htmlFor="credential-shared"
          >
            <span className="flex min-w-0 flex-col">
              <span className="font-medium text-ink text-label">
                Share with the team
              </span>
              <span className="text-ink-muted text-xs">
                Teammates can start runs with this key. It stays hidden.
              </span>
            </span>
            <Switch
              checked={field.state.value}
              id="credential-shared"
              onCheckedChange={field.handleChange}
            />
          </label>
        )}
      </form.Field>
      {failure === null ? null : (
        <DialogFrame.Failure
          reason={failure}
          title="Couldn't connect the key"
        />
      )}
      <button className="hidden" type="submit" />
      <DialogFooter
        disabled={key.length < 8}
        label="Connect"
        onCancel={onClose}
        onConfirm={submit}
        pending={submitting}
        pendingLabel="Checking…"
      />
    </form>
  );
}

export function ConnectCredentialDialog({
  onClose,
  open,
}: {
  readonly onClose: () => void;
  readonly open: boolean;
}) {
  return (
    <DialogFrame onClose={onClose} open={open} width="form">
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>Connect a coding agent</DialogFrame.Title>
          <DialogFrame.Description>
            Avazal checks the key with the agent, then uses it to start runs for
            you.
          </DialogFrame.Description>
        </DialogFrame.Heading>
        <DialogFrame.Close />
      </DialogFrame.Header>
      {open ? <ConnectForm onClose={onClose} /> : null}
    </DialogFrame>
  );
}
