import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { type ShouldBlockFn, useBlocker } from "@tanstack/react-router";

type Move = Parameters<ShouldBlockFn>[0];

const ALWAYS = () => true;

export function LeaveGuard({
  blocks = ALWAYS,
  description = "You have changes that aren't saved. Leaving now discards them.",
  title = "Discard unsaved changes?",
  unsaved,
}: {
  readonly blocks?: (move: Move) => boolean;
  readonly description?: string;
  readonly title?: string;
  readonly unsaved: boolean;
}) {
  const blocker = useBlocker({
    shouldBlockFn: (move) => unsaved && blocks(move),
    enableBeforeUnload: unsaved,
    withResolver: true,
  });
  return (
    <ConfirmDialog
      confirmLabel="Discard"
      description={description}
      onClose={() => blocker.reset?.()}
      onConfirm={() => blocker.proceed?.()}
      open={blocker.status === "blocked"}
      title={title}
      tone="destructive"
    />
  );
}
