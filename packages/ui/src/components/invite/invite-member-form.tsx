import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import type { ComponentProps, ReactNode } from "react";

export function InviteMemberForm({
  children,
  disabled,
  onClose,
  onSubmit,
  pending = false,
  ...panel
}: Pick<
  ComponentProps<typeof DialogPanel>,
  "open" | "onClose" | "title" | "pending"
> & {
  readonly children: ReactNode;
  readonly disabled?: boolean;
  readonly onSubmit: () => void;
}) {
  return (
    <DialogPanel onClose={onClose} pending={pending} width="form" {...panel}>
      <form
        className="contents"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {children}
        <DialogFooter
          disabled={disabled}
          label="Send invite"
          onCancel={onClose}
          onConfirm={onSubmit}
          pending={pending}
          pendingLabel="Sending…"
        />
      </form>
    </DialogPanel>
  );
}
