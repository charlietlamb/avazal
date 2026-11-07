import type { SmartLabel } from "@avazal/schema/mail/ai";
import { Button } from "@avazal/ui/components/buttons/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { useState } from "react";

export function DeleteLabelButton({
  label,
  onDelete,
}: {
  readonly label: SmartLabel;
  readonly onDelete: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        className="px-2 text-destructive hover:text-destructive/80"
        onClick={() => setOpen(true)}
        size="mail"
        type="button"
        variant="quiet"
      >
        Delete
      </Button>
      <ConfirmDialog
        confirmLabel="Delete label"
        description={`Avazal stops labeling mail as ${label.name} and removes it from every thread. Your mail stays where it is.`}
        onClose={() => setOpen(false)}
        onConfirm={onDelete}
        open={open}
        title={`Delete ${label.name}?`}
        tone="destructive"
      />
    </>
  );
}
