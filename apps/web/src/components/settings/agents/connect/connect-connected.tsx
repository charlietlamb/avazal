import type { Connection } from "@avazal/schema/agents/connections/connection";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { Button } from "@avazal/ui/components/buttons/button";
import { useRemoveCredential } from "@/agents/use-credential-actions";
import {
  ConnectStatus,
  NOTE_ACTION,
} from "@/components/settings/agents/connect/connect-status";

export function ConnectConnected({
  connection,
  onClose,
}: {
  readonly connection: Connection;
  readonly onClose: () => void;
}) {
  const remove = useRemoveCredential();
  const { name } = HARNESS_INFO[connection.harness];
  return (
    <ConnectStatus
      actions={
        <Button onClick={onClose} size="mail" variant="default">
          Done
        </Button>
      }
      harness={connection.harness}
      headline={`Connected as ${connection.principal}`}
      note={
        <button
          className={NOTE_ACTION}
          onClick={() => remove(connection.id).then(onClose, onClose)}
          type="button"
        >
          Disconnect
        </button>
      }
      title={name}
      tone="ok"
    >
      Runs you start on {name} use your {name} account and plan.
    </ConnectStatus>
  );
}
