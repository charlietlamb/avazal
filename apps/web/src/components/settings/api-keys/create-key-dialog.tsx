import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { CreateKeyForm } from "@/components/settings/api-keys/create-key-form";
import { CreatedKeyView } from "@/components/settings/api-keys/created-key-view";
import { useCreateAgentKey } from "@/settings/api-keys/use-agent-keys";

export function CreateKeyDialog({
  onClose,
  open,
}: {
  readonly onClose: () => void;
  readonly open: boolean;
}) {
  const { created, failure, form, reset } = useCreateAgentKey();
  const close = () => {
    reset();
    onClose();
  };
  return (
    <DialogFrame
      initialFocus={() => document.getElementById("name")}
      onClose={close}
      open={open}
      width="form"
    >
      {created === undefined ? (
        <CreateKeyForm failure={failure} form={form} onClose={close} />
      ) : (
        <CreatedKeyView created={created} onDone={close} />
      )}
    </DialogFrame>
  );
}
