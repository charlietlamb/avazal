import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { connectRecovery } from "@/chat/connect/connect-recovery";
import { startChatConnect } from "@/errors/show-error-toast";

export function ConnectQueryFailure({
  error,
  installing,
  refreshing,
  onInstall,
  onRefresh,
  title = "Slack Connect unavailable",
}: {
  readonly error: unknown;
  readonly installing: boolean;
  readonly refreshing: boolean;
  readonly onInstall: () => void;
  readonly onRefresh: () => void;
  readonly title?: string;
}) {
  const recovery = connectRecovery(error);
  const needsBot =
    recovery === "installSlackConnect" || recovery === "reconnectSlackConnect";
  return (
    <>
      <DialogFrame.Failure
        reason={failureReason(error, "Slack")}
        title={title}
      />
      {needsBot ? (
        <>
          <p className="text-ink-subtle text-label">
            Authorize Avazal’s Slack Connect permissions for this workspace to
            manage invitations here. Slack will show the permissions and ask you
            to approve.
          </p>
          <p className="text-ink-subtle text-xs">
            Requires an eligible Slack plan and a workspace administrator or
            owner. Reconnecting does not change your role.
          </p>
        </>
      ) : null}
      <div className="flex gap-2">
        {needsBot ? (
          <Button
            disabled={installing}
            onClick={onInstall}
            size="mail"
            variant="brand"
          >
            {recovery === "installSlackConnect"
              ? "Install Slack Connect"
              : "Reconnect Slack Connect"}
          </Button>
        ) : null}
        {recovery === "reconnectSlack" ? (
          <Button
            onClick={() => startChatConnect("slack")}
            size="mail"
            variant="brand"
          >
            Reconnect Slack
          </Button>
        ) : null}
        <Button
          disabled={refreshing}
          onClick={onRefresh}
          size="mail"
          variant="ghost"
        >
          Refresh
        </Button>
      </div>
    </>
  );
}
