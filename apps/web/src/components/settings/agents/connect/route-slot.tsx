import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { RouteCopy } from "@avazal/schema/agents/connections/route-copy";
import { Button } from "@avazal/ui/components/buttons/button";
import { StatusLabel } from "@/components/agents/status-label";

const connectedLabel = (connection: Connection) => {
  if (!connection.mine) {
    return "Shared";
  }
  return connection.access._tag === "Key"
    ? connection.access.hint
    : "Connected";
};

export function RouteSlot({
  connection,
  copy,
  onBroken,
  onConnect,
}: {
  readonly connection: Connection | undefined;
  readonly copy: RouteCopy;
  readonly onBroken: (connection: Connection) => void;
  readonly onConnect: () => void;
}) {
  if (connection?.status === "ok") {
    return <StatusLabel tone="ok">{connectedLabel(connection)}</StatusLabel>;
  }
  return (
    <Button
      className="group-focus-within/route:bg-foreground group-focus-within/route:text-background group-hover/route:bg-foreground group-hover/route:text-background"
      onClick={
        connection === undefined ? onConnect : () => onBroken(connection)
      }
      size="compact-sm"
      variant="hairline"
    >
      {connection === undefined ? copy.action : copy.reconnect}
    </Button>
  );
}
