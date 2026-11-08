import type { Workspace } from "@avazal/schema/chat/chat";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { disconnectCopy } from "@/chat/workspace/workspace-copy";

export function DisconnectWorkspaceDialog({
  onClose,
  onConfirm,
  open,
  workspace,
}: {
  readonly onClose: () => void;
  readonly onConfirm: () => void | Promise<void>;
  readonly open: boolean;
  readonly workspace: Pick<Workspace, "name" | "provider">;
}) {
  return (
    <ConfirmDialog
      {...disconnectCopy(workspace)}
      onClose={onClose}
      onConfirm={onConfirm}
      open={open}
      tone="destructive"
    />
  );
}
