import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { failureReason } from "@/chat/composer/sending/send-failure";

export function FeaturedWorkflowsStatus({
  error,
  onRetry,
}: {
  readonly error: unknown;
  readonly onRetry: () => void;
}) {
  if (error === null) {
    return <p className="text-ink-subtle text-label">Loading workflows…</p>;
  }
  return (
    <>
      <DialogFrame.Failure
        reason={failureReason(error, "Slack")}
        title="Could not load workflows"
      />
      <Button onClick={onRetry} size="mail" variant="line">
        Try again
      </Button>
    </>
  );
}
