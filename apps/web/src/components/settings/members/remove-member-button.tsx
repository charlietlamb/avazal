import { Button } from "@avazal/ui/components/button";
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
      <Button
        aria-label={`Remove ${name}`}
        onClick={() => setOpen(true)}
        size="mail-icon"
        variant="ghost"
      >
        <XIcon />
      </Button>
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
