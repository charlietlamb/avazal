import type { Connection } from "@avazal/schema/agents/connections/connection";
import { useQuery } from "@tanstack/react-query";
import { credentialsQuery } from "@/agents/agents-queries";
import type { SavedStep } from "@/agents/connect-step";
import { ConnectBroken } from "@/components/settings/agents/connect/connect-broken";
import { ConnectConnected } from "@/components/settings/agents/connect/connect-connected";
import { ConnectFailed } from "@/components/settings/agents/connect/connect-failed";

export function ConnectSaved({
  onClose,
  onReconnect,
  onRetry,
  step,
}: {
  readonly onClose: () => void;
  readonly onReconnect: (connection: Connection) => void;
  readonly onRetry: () => void;
  readonly step: SavedStep;
}) {
  const list = useQuery(credentialsQuery());
  const connection = list.data?.find(({ id }) => id === step.id);
  if (connection === undefined) {
    return list.isPending ? (
      <div aria-busy="true" className="h-32" />
    ) : (
      <ConnectFailed onRetry={onRetry} reason="That connection was removed." />
    );
  }
  return step._tag === "Broken" ? (
    <ConnectBroken
      connection={connection}
      onClose={onClose}
      onReconnect={() => onReconnect(connection)}
    />
  ) : (
    <ConnectConnected connection={connection} onClose={onClose} />
  );
}
