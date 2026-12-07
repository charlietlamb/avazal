import type { Workspace } from "@avazal/schema/chat/chat";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import type { ConnectBackend } from "@/chat/api/slack-connect-api";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { useSlackConnectDialog } from "@/chat/connect/use-slack-connect-dialog";
import { ConnectInvitationDetails } from "@/components/chat/channels/connect/connect-invitation-details";
import { ConnectInviteReview } from "@/components/chat/channels/connect/connect-invite-review";
import { ConnectOverview } from "@/components/chat/channels/connect/connect-overview";
import { OperationFailure } from "@/components/chat/feedback/operation-failure";

const outcomeCopy = {
  sent: "Invitation sent. Awaiting acceptance and approval in Slack.",
  accepted:
    "Invitation accepted. Administrator approval may still be required.",
  approved:
    "Invitation approved for this workspace. Other approvals may still be required.",
  declined: "Invitation declined.",
} as const;

function ConnectBody({
  dialog,
}: {
  readonly dialog: ReturnType<typeof useSlackConnectDialog>;
}) {
  const { view, save } = dialog;
  if (view.kind === "review") {
    return (
      <ConnectInviteReview
        command={view.command}
        disabled={dialog.unresolved}
        key={view.summary}
        onBack={dialog.back}
        onConfirm={(command) => save.mutate(command)}
        pending={save.isPending}
        summary={view.summary}
      />
    );
  }
  const opened =
    view.kind === "invitation"
      ? dialog.invitations.find((invitation) => invitation.id === view.id)
      : undefined;
  if (opened === undefined) {
    return <ConnectOverview dialog={dialog} />;
  }
  return (
    <ConnectInvitationDetails
      admin={dialog.adminInvite(opened.id)}
      canInvite={dialog.canInvite}
      invitation={opened}
      onBack={dialog.back}
      onReview={dialog.onReview}
    />
  );
}

export function SlackConnectDialog({
  workspace,
  onClose,
  backend,
}: {
  readonly workspace: Workspace;
  readonly backend?: ConnectBackend;
  readonly onClose: () => void;
}) {
  const dialog = useSlackConnectDialog(workspace, backend);
  const { save, install } = dialog;
  return (
    <DialogPanel
      description={workspace.name}
      onClose={onClose}
      pending={save.isPending || install.isPending}
      title="Slack Connect"
      width="form"
    >
      {save.isSuccess ? (
        <p className="text-ink-subtle text-label" role="status">
          {outcomeCopy[save.data.state]}
        </p>
      ) : null}
      <ConnectBody dialog={dialog} />
      {save.isError ? (
        <OperationFailure
          error={save.error}
          onConfirmed={() => {
            save.reset();
            dialog.back();
            dialog.refresh();
          }}
          onRejected={dialog.onRejected}
          title="Could not confirm invitation change"
        />
      ) : null}
      {install.isError ? (
        <DialogFrame.Failure
          reason={failureReason(install.error, "Slack")}
          title="Could not open Slack installation"
        />
      ) : null}
    </DialogPanel>
  );
}
