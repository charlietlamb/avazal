import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { Button } from "@avazal/ui/components/buttons/button";
import { ConnectStatus } from "@/components/settings/agents/connect/connect-status";

export function ConnectDeviceStep({
  harness,
  onBack,
}: {
  readonly harness: HarnessId;
  readonly onBack: () => void;
}) {
  const { name } = HARNESS_INFO[harness];
  return (
    <ConnectStatus
      actions={
        <Button onClick={onBack} size="mail" variant="line">
          Back
        </Button>
      }
      harness={harness}
      headline="Waiting for your Mac"
      title={routeCopy(harness, "device").heading}
      tone="pending"
    >
      Open the Avazal app on your Mac with {name} signed in. It links your plan
      on its own.
    </ConnectStatus>
  );
}
