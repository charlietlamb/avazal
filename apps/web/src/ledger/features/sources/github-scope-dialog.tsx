import type { GitHubConnection } from "@/ledger/api/contract/github";
import { Button } from "@/ledger/components/controls/button";
import { Dialog } from "@/ledger/components/dialog/dialog";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { GitHubManageLink } from "@/ledger/features/sources/github-manage-link";
import { GitHubScope } from "@/ledger/features/sources/github-scope";

export function GitHubScopeDialog({
  connection,
  manager,
  open,
  onClose,
}: {
  readonly connection: GitHubConnection;
  readonly manager: boolean;
  readonly open: boolean;
  readonly onClose: () => void;
}) {
  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      open={open}
    >
      <Dialog.Popup className="max-h-[calc(100vh-4rem)] w-130">
        <Dialog.Header>Record from GitHub</Dialog.Header>
        <div className="-mt-2 flex h-7 shrink-0 items-center gap-2">
          <SourceIcon className="text-icon" kind="github" size={14} />
          <div className="min-w-0 grow truncate text-ink-body text-label/4.5">
            {connection.account}
          </div>
          {manager ? <GitHubManageLink href={connection.manageUrl} /> : null}
        </div>
        <div className="flex h-110 min-h-0 flex-col overflow-y-auto">
          <GitHubScope connection={connection} manager={manager} />
        </div>
        <div className="flex items-center justify-end gap-2 border-border-subtle border-t pt-4">
          <Dialog.Close render={<Button variant="ghost" />}>Later</Dialog.Close>
          <Dialog.Close render={<Button variant="primary" />}>
            Start recording
          </Dialog.Close>
        </div>
      </Dialog.Popup>
    </Dialog>
  );
}
