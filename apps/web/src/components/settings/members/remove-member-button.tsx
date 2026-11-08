import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { XIcon } from "@phosphor-icons/react";
import { useState } from "react";

export function RemoveMemberButton({
  name,
  onRemove,
}: {
  readonly name: string;
  readonly onRemove: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton
        aria-label={`Remove ${name}`}
        look="mail"
        onClick={() => setOpen(true)}
      >
        <XIcon />
      </IconButton>
      <ConfirmDialog
        confirmLabel="Remove"
        description={`${name} loses access to this workspace. Their own connected mailboxes stay with them.`}
        onClose={() => setOpen(false)}
        onConfirm={async () => {
          await onRemove();
        }}
        open={open}
        title={`Remove ${name}?`}
        tone="destructive"
      />
    </>
  );
}
