import { KEY_EXPIRY_OPTIONS } from "@avazal/schema/agents/agent-keys";
import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useStore } from "@tanstack/react-form";
import { ScopePicker } from "@/components/settings/api-keys/scope-picker";
import type { useCreateAgentKey } from "@/settings/api-keys/use-agent-keys";

const nameValidator = ({ value }: { value: string }) =>
  value.trim() === "" ? "Give the key a name." : undefined;

const scopesValidator = ({ value }: { value: readonly string[] }) =>
  value.length === 0 ? "Give the key access to at least one area." : undefined;

export function CreateKeyForm({
  failure,
  form,
  identity,
  onClose,
}: Pick<ReturnType<typeof useCreateAgentKey>, "failure" | "form"> & {
  readonly identity?: AgentIdentity;
  readonly onClose: () => void;
}) {
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const scopeError = useStore(
    form.store,
    (state) => state.fieldMeta.scopes?.errors[0]
  );
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <>
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>
            {identity === undefined
              ? "Create an API key"
              : `Create a key for ${identity.name}`}
          </DialogFrame.Title>
          <DialogFrame.Description>
            {identity === undefined
              ? "Agents use it to act as you in this workspace, limited to the permissions you pick."
              : `Agents using it post as ${identity.name}, limited to its permissions and the ones you pick.`}
          </DialogFrame.Description>
        </DialogFrame.Heading>
        <DialogFrame.Close disabled={submitting} />
      </DialogFrame.Header>
      <form
        className="contents"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <form.AppField name="name" validators={{ onSubmit: nameValidator }}>
          {(field) => (
            <field.TextField
              autoComplete="off"
              label="Name"
              placeholder="Claude Code"
              size="default"
            />
          )}
        </form.AppField>
        <form.AppField name="expiry">
          {(field) => (
            <field.SelectField
              label="Expires"
              options={KEY_EXPIRY_OPTIONS}
              size="default"
            />
          )}
        </form.AppField>
        <form.Field name="scopes" validators={{ onSubmit: scopesValidator }}>
          {(field) => (
            <ScopePicker
              onChange={field.handleChange}
              value={field.state.value}
            />
          )}
        </form.Field>
        {typeof scopeError === "string" ? (
          <p className="text-[12px] text-ink-muted">{scopeError}</p>
        ) : null}
        {failure === null ? null : (
          <DialogFrame.Failure
            reason={failure}
            title="Couldn't create the key"
          />
        )}
        <button aria-label="Create key" className="hidden" type="submit" />
        <DialogFooter
          label="Create key"
          onCancel={onClose}
          onConfirm={submit}
          pending={submitting}
          pendingLabel="Creating…"
        />
      </form>
    </>
  );
}
