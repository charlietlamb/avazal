import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { useBlocker } from "@tanstack/react-router";

export function LeaveGuard({ unsaved }: { readonly unsaved: boolean }) {
  const blocker = useBlocker({
    shouldBlockFn: () => unsaved,
    enableBeforeUnload: unsaved,
    withResolver: true,
  });
  return (
    <ConfirmDialog
      confirmLabel="Discard"
      description="You have changes that aren't saved. Leaving now discards them."
      onClose={() => blocker.reset?.()}
      onConfirm={() => blocker.proceed?.()}
      open={blocker.status === "blocked"}
      title="Discard unsaved changes?"
      tone="destructive"
    />
  );
}
