import type { Workspace } from "@avazal/schema/chat/chat";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import type { ConnectBackend } from "@/chat/api/slack-connect-api";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { useSlackConnectDialog } from "@/chat/connect/use-slack-connect-dialog";
import { ConnectInvitationList } from "@/components/chat/channels/connect/connect-invitation-list";
import { ConnectInviteForm } from "@/components/chat/channels/connect/connect-invite-form";
import { ConnectInviteReview } from "@/components/chat/channels/connect/connect-invite-review";
import { ConnectQueryFailure } from "@/components/chat/channels/connect/connect-query-failure";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { OperationFailure } from "@/components/chat/feedback/operation-failure";

const outcomeCopy = {
  sent: "Invitation sent. Awaiting acceptance and approval in Slack.",
  accepted:
    "Invitation accepted. Administrator approval may still be required.",
  approved:
    "Invitation approved for this workspace. Other approvals may still be required.",
  declined: "Invitation declined.",
} as const;

export function SlackConnectDialog({
  workspace,
  onClose,
  backend,
}: {
  readonly workspace: Workspace;
  readonly backend?: ConnectBackend;
  readonly onClose: () => void;
}) {
  const {
    review,
    setReview,
    query,
    install,
    save,
    unresolved,
    onRejected,
    onReview,
    canInvite,
    invites,
    channels,
  } = useSlackConnectDialog(workspace, backend);
  return (
    <ChatDialog
      description={workspace.name}
      onClose={onClose}
      open
      pending={save.isPending || install.isPending}
      title="Slack Connect"
      width="form"
    >
      {save.isSuccess ? (
        <p className="text-ink-subtle text-label" role="status">
          {outcomeCopy[save.data.state]}
        </p>
      ) : null}
      {review ? (
        <ConnectInviteReview
          command={review.command}
          disabled={unresolved}
          key={review.summary}
          onBack={() => setReview(null)}
          onConfirm={(command) => save.mutate(command)}
          pending={save.isPending}
          summary={review.summary}
        />
      ) : (
        <>
          {query.isPending ? (
            <p className="text-ink-subtle text-label">Loading invitations…</p>
          ) : null}
          {query.isError ? (
            <ConnectQueryFailure
              error={query.error}
              installing={install.isPending}
              onInstall={() => install.mutate()}
              onRefresh={() => {
                query.refetch().catch(() => undefined);
              }}
              refreshing={query.isFetching}
            />
          ) : null}
          {query.isSuccess ? (
            <fieldset
              className="flex flex-col gap-4"
              disabled={unresolved || save.isPending}
            >
              <ConnectInvitationList
                canInvite={canInvite}
                invites={invites}
                onReview={onReview}
              />
              {query.hasNextPage ? (
                <Button
                  disabled={query.isFetchingNextPage}
                  onClick={() => {
                    query.fetchNextPage().catch(() => undefined);
                  }}
                  size="mail"
                  variant="ghost"
                >
                  Load more
                </Button>
              ) : null}
              {canInvite ? (
                <ConnectInviteForm channels={channels} onReview={onReview} />
              ) : (
                <p className="text-ink-subtle text-xs">
                  Reconnect Slack Connect with invitation permission to send or
                  accept invitations.
                </p>
              )}
              <Button
                disabled={query.isFetching}
                onClick={() => {
                  query.refetch().catch(() => undefined);
                }}
                size="mail"
                variant="ghost"
              >
                Refresh invitations
              </Button>
            </fieldset>
          ) : null}
        </>
      )}
      {save.isError ? (
        <OperationFailure
          error={save.error}
          onConfirmed={() => {
            save.reset();
            setReview(null);
            query.refetch().catch(() => undefined);
          }}
          onRejected={onRejected}
          title="Could not confirm invitation change"
        />
      ) : null}
      {install.isError ? (
        <DialogFrame.Failure
          reason={failureReason(install.error, "Slack")}
          title="Could not open Slack installation"
        />
      ) : null}
    </ChatDialog>
  );
}
