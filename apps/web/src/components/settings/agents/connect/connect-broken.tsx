import { accessKindOf } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { useRemoveCredential } from "@/agents/use-credential-actions";
import {
  ConnectStatus,
  NOTE_ACTION,
} from "@/components/settings/agents/connect/connect-status";

export function ConnectBroken({
  connection,
  onClose,
  onReconnect,
}: {
  readonly connection: Connection;
  readonly onClose: () => void;
  readonly onReconnect: () => void;
}) {
  const remove = useRemoveCredential();
  const { name } = HARNESS_INFO[connection.harness];
  const copy = routeCopy(connection.harness, accessKindOf(connection.access));
  return (
    <ConnectStatus
      actions={
        <Button onClick={onReconnect} size="mail" variant="default">
          {copy.reconnect}
        </Button>
      }
      harness={connection.harness}
      headline={`${name} ${copy.broken.toLowerCase()}`}
      note={
        connection.mine ? (
          <button
            className={cn(
              NOTE_ACTION,
              "text-destructive hover:text-destructive"
            )}
            onClick={() => remove(connection.id).then(onClose, onClose)}
            type="button"
          >
            Remove
          </button>
        ) : null
      }
      title={name}
      tone="error"
    >
      Runs that use it will fail until you reconnect.
    </ConnectStatus>
  );
}
