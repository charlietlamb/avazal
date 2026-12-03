import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useStore } from "@tanstack/react-form";
import { AudienceField } from "@/components/settings/agents/identities/audience-field";
import { CanField } from "@/components/settings/agents/identities/can-field";
import { FrontsField } from "@/components/settings/agents/identities/fronts-field";
import { IdentityPersona } from "@/components/settings/agents/identities/identity-persona";
import { InField } from "@/components/settings/agents/identities/in-field";
import { InstructionsField } from "@/components/settings/agents/identities/instructions-field";
import { PostingField } from "@/components/settings/agents/identities/posting-field";
import { ScopeField } from "@/components/settings/agents/identities/scope-field";
import { useWorkspaces } from "@/components/shell/account/use-workspaces";
import { authClient } from "@/lib/auth/auth-client";
import { useIdentityForm } from "@/settings/agents/use-agent-identities";
import { useBot } from "@/settings/agents/use-bot";

export function IdentityDialog({
  identity,
  onClose,
  onDelete,
  open,
}: {
  readonly identity: AgentIdentity | undefined;
  readonly onClose: () => void;
  readonly onDelete: (identity: AgentIdentity) => void;
  readonly open: boolean;
}) {
  const { clearTaken, failure, form, taken } = useIdentityForm(
    identity,
    onClose
  );
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const workspace = useWorkspaces().active?.name ?? "your workspace";
  const user = authClient.useSession().data?.user;
  const bot = useBot();
  const owner = { image: user?.image, name: user?.name ?? "You" };
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <DialogFrame
      initialFocus={() => document.getElementById("name")}
      onClose={onClose}
      open={open}
      pending={submitting}
      width="wide"
    >
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>
            {identity === undefined ? "New identity" : `Edit ${identity.name}`}
          </DialogFrame.Title>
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
        <div className="-mx-5 flex max-h-150 flex-col gap-5 overflow-y-auto px-5">
          <IdentityPersona
            clearTaken={clearTaken}
            form={form}
            identityId={identity?.id}
            owner={owner.name}
            taken={taken}
          />
          <ScopeField form={form} workspace={workspace} />
          <FrontsField form={form} identityId={identity?.id} />
          <CanField form={form} />
          <InField form={form} />
          <AudienceField form={form} workspace={workspace} />
          <PostingField bot={bot} form={form} owner={owner} />
          <InstructionsField form={form} />
          {identity === undefined ? null : (
            <form.AppField name="enabled">
              {(field) => (
                <field.SwitchField
                  description="Paused identities can't sign in, post or be prompted."
                  label="Active"
                />
              )}
            </form.AppField>
          )}
        </div>
        {failure === null ? null : (
          <DialogFrame.Failure
            reason={failure}
            title="Couldn't save the identity"
          />
        )}
        <button
          aria-label={identity === undefined ? "Create identity" : "Save"}
          className="hidden"
          type="submit"
        />
        <DialogFooter
          label={identity === undefined ? "Create identity" : "Save"}
          onCancel={onClose}
          onConfirm={submit}
          pending={submitting}
          pendingLabel="Saving…"
        >
          {identity === undefined ? null : (
            <Button
              className="h-7.5 px-2"
              onClick={() => onDelete(identity)}
              size="mail"
              type="button"
              variant="quiet"
            >
              Delete
            </Button>
          )}
        </DialogFooter>
      </form>
    </DialogFrame>
  );
}
