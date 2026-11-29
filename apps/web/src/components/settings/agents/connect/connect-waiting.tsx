import { accessKindOf } from "@avazal/schema/agents/connections/access";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { Button } from "@avazal/ui/components/buttons/button";
import { useQuery } from "@tanstack/react-query";
import { credentialsQuery } from "@/agents/agents-queries";
import type { ConnectStep } from "@/agents/connect-step";
import { ConnectConnected } from "@/components/settings/agents/connect/connect-connected";
import {
  ConnectStatus,
  NOTE_ACTION,
} from "@/components/settings/agents/connect/connect-status";

const POLL_MS = 1500;

export function ConnectWaiting({
  onClose,
  step,
}: {
  readonly onClose: () => void;
  readonly step: Extract<ConnectStep, { _tag: "Waiting" }>;
}) {
  const list = useQuery({ ...credentialsQuery(), refetchInterval: POLL_MS });
  const arrived = list.data?.find(
    (connection) =>
      !step.known.includes(connection.id) &&
      connection.harness === step.harness &&
      accessKindOf(connection.access) === "oauth"
  );
  if (arrived !== undefined) {
    return <ConnectConnected connection={arrived} onClose={onClose} />;
  }
  const { name } = HARNESS_INFO[step.harness];
  return (
    <ConnectStatus
      actions={
        <Button onClick={onClose} size="mail" variant="line">
          Cancel
        </Button>
      }
      harness={step.harness}
      headline={`Waiting for ${name}`}
      note={
        <a
          className={NOTE_ACTION}
          href={step.url}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open sign-in again
        </a>
      }
      title={routeCopy(step.harness, "oauth").heading}
      tone="pending"
    >
      Finish signing in on the tab we opened, then come back here.
    </ConnectStatus>
  );
}
