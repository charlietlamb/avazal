import { Button } from "@avazal/ui/components/buttons/button";
import { ConnectStatus } from "@/components/settings/agents/connect/connect-status";

export function ConnectFailed({
  onRetry,
  reason,
}: {
  readonly onRetry: () => void;
  readonly reason: string;
}) {
  return (
    <ConnectStatus
      actions={
        <Button onClick={onRetry} size="mail" variant="line">
          Try again
        </Button>
      }
      harness={null}
      headline="Couldn't connect"
      title="Connect an agent"
      tone="error"
    >
      {reason}
    </ConnectStatus>
  );
}
