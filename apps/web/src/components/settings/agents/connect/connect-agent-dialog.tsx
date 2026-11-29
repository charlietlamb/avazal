import { accessKindOf } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { Match } from "effect";
import type { ComponentType } from "react";
import type {
  ConnectStep,
  PastedAccess,
  SavedStep,
} from "@/agents/connect-step";
import { useRouteAction } from "@/agents/use-route-action";
import { ConnectDeviceStep } from "@/components/settings/agents/connect/connect-device-step";
import { ConnectFailed } from "@/components/settings/agents/connect/connect-failed";
import { ConnectKeyStep } from "@/components/settings/agents/connect/connect-key-step";
import { ConnectRoutes } from "@/components/settings/agents/connect/connect-routes";
import { ConnectRoutineStep } from "@/components/settings/agents/connect/connect-routine-step";
import { ConnectSaved } from "@/components/settings/agents/connect/connect-saved";
import { ConnectWaiting } from "@/components/settings/agents/connect/connect-waiting";

interface RouteStepProps {
  readonly harness: HarnessId;
  readonly onBack: () => void;
  readonly onConnected: (connection: Connection) => unknown;
}

const ROUTE_STEPS: Readonly<
  Record<PastedAccess, ComponentType<RouteStepProps>>
> = {
  key: ConnectKeyStep,
  routine: ConnectRoutineStep,
  device: ConnectDeviceStep,
};

export function ConnectAgentDialog({
  onClose,
  onStep,
  step,
}: {
  readonly onClose: () => void;
  readonly onStep: (step: ConnectStep) => void;
  readonly step: ConnectStep | null;
}) {
  const connect = useRouteAction(onStep);
  const back = () => onStep({ _tag: "Routes" });
  const reconnect = (connection: Connection) =>
    connect(connection.harness, accessKindOf(connection.access));
  const saved = (savedStep: SavedStep) => (
    <ConnectSaved
      onClose={onClose}
      onReconnect={reconnect}
      onRetry={back}
      step={savedStep}
    />
  );
  return (
    <DialogFrame
      onClose={onClose}
      open={step !== null}
      width={step?._tag === "Routes" ? "picker" : "form"}
    >
      {step === null
        ? null
        : Match.valueTags(step, {
            Routes: () => (
              <ConnectRoutes
                onBroken={({ id }) => onStep({ _tag: "Broken", id })}
                onConnect={connect}
              />
            ),
            Route: ({ access, harness }) => {
              const Step = ROUTE_STEPS[access];
              return (
                <Step harness={harness} onBack={back} onConnected={onClose} />
              );
            },
            Waiting: (waiting) => (
              <ConnectWaiting onClose={onClose} step={waiting} />
            ),
            Connected: saved,
            Broken: saved,
            Failed: ({ reason }) => (
              <ConnectFailed onRetry={back} reason={reason} />
            ),
          })}
    </DialogFrame>
  );
}
