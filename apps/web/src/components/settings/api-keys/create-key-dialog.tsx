import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { useStore } from "@tanstack/react-form";
import { CreateKeyForm } from "@/components/settings/api-keys/create-key-form";
import { CreatedKeyView } from "@/components/settings/api-keys/created-key-view";
import { useCreateAgentKey } from "@/settings/api-keys/use-agent-keys";

const titleOf = (identity: AgentIdentity | undefined, created: boolean) => {
  if (created) {
    return "Copy your new key";
  }
  return identity === undefined
    ? "Create an API key"
    : `Create a key for ${identity.name}`;
};

export function CreateKeyDialog({
  identity,
  onClose,
  open,
}: {
  readonly identity?: AgentIdentity;
  readonly onClose: () => void;
  readonly open: boolean;
}) {
  const { created, failure, form, reset } = useCreateAgentKey(identity);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const close = () => {
    reset();
    onClose();
  };
  return (
    <DialogPanel
      description={
        created === undefined ? undefined : "You won't see this key again."
      }
      onClose={close}
      open={open}
      pending={submitting}
      title={titleOf(identity, created !== undefined)}
      width="form"
    >
      {created === undefined ? (
        <CreateKeyForm failure={failure} form={form} onClose={close} />
      ) : (
        <CreatedKeyView created={created} onDone={close} />
      )}
    </DialogPanel>
  );
}
