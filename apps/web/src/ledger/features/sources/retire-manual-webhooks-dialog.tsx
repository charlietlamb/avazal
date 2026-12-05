import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { plural } from "@avazal/ui/lib/text/plural";
import { useGitHubSetupContext } from "@/ledger/features/sources/github-setup-context";

export function RetireManualWebhooksDialog() {
  const { state, actions } = useGitHubSetupContext();
  if (!state.confirming) {
    return null;
  }
  return (
    <ConfirmDialog
      confirmLabel="Retire and connect"
      description={`Avazal stops receiving events through ${plural(state.manualWebhooks, "manual GitHub webhook")}. Past events stay visible.`}
      onClose={actions.cancel}
      onConfirm={actions.confirm}
      open
      title="Replace manual webhooks with the GitHub App?"
      tone="destructive"
    />
  );
}
