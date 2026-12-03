import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { failureReason } from "@/chat/composer/sending/send-failure";
import type { useSlackConnectDialog } from "@/chat/connect/use-slack-connect-dialog";
import { ConnectInvitationList } from "@/components/chat/channels/connect/connect-invitation-list";
import { ConnectInviteForm } from "@/components/chat/channels/connect/connect-invite-form";
import { ConnectQueryFailure } from "@/components/chat/channels/connect/connect-query-failure";

const invitationAccess = ({
  query,
  canInvite,
  channels,
  onReview,
}: ReturnType<typeof useSlackConnectDialog>) => {
  if (!query.isSuccess) {
    return null;
  }
  return canInvite ? (
    <ConnectInviteForm channels={channels} onReview={onReview} />
  ) : (
    <p className="text-ink-subtle text-xs">
      Reconnect Slack Connect with invitation permission to send or accept
      invitations.
    </p>
  );
};

export function ConnectOverview({
  dialog,
}: {
  readonly dialog: ReturnType<typeof useSlackConnectDialog>;
}) {
  const { query, session, install } = dialog;
  const sessionFailed = session.isError && !query.isSuccess;
  const loading = !(dialog.listed || query.isError || sessionFailed);
  const invite = invitationAccess(dialog);
  return (
    <fieldset
      className="flex flex-col gap-4"
      disabled={dialog.unresolved || dialog.save.isPending}
    >
      {dialog.listed ? (
        <ConnectInvitationList
          invitations={dialog.invitations}
          onOpen={dialog.open}
        />
      ) : null}
      {loading ? (
        <p className="text-ink-subtle text-label">Loading invitations…</p>
      ) : null}
      {sessionFailed ? (
        <DialogFrame.Failure
          reason={failureReason(session.error, "Slack")}
          title="Couldn't read invitations from Slack"
        />
      ) : null}
      {dialog.morePages ? (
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
      {query.isError ? (
        <ConnectQueryFailure
          error={query.error}
          installing={install.isPending}
          onInstall={() => install.mutate()}
          onRefresh={dialog.refresh}
          refreshing={dialog.refreshing}
          title={
            dialog.listed
              ? "Sending and approving need Slack Connect access"
              : "Slack Connect unavailable"
          }
        />
      ) : null}
      {invite}
      {query.isError ? null : (
        <Button
          disabled={dialog.refreshing}
          onClick={dialog.refresh}
          size="mail"
          variant="ghost"
        >
          Refresh invitations
        </Button>
      )}
    </fieldset>
  );
}
