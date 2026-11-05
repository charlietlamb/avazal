import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { useBlocker } from "@tanstack/react-router";

export function LabelLeaveGuard({ unsaved }: { readonly unsaved: boolean }) {
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      unsaved && current.pathname !== next.pathname,
    enableBeforeUnload: unsaved,
    withResolver: true,
  });
  return (
    <ConfirmDialog
      confirmLabel="Discard"
      description="Your changes to this label aren't saved. Leaving now discards them."
      onClose={() => blocker.reset?.()}
      onConfirm={() => blocker.proceed?.()}
      open={blocker.status === "blocked"}
      title="Discard changes?"
      tone="destructive"
    />
  );
}
