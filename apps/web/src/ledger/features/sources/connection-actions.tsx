import type { ConnectionSource } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { ConnectionActionsMenu } from "@/ledger/features/sources/connection-actions-menu";
import { useConnectionActions } from "@/ledger/features/sources/use-connection-actions";

export function ConnectionActions({
  source,
}: {
  readonly source: ConnectionSource;
}) {
  const actions = useConnectionActions(source);
  if (!actions.connectable) {
    return null;
  }
  return (
    <>
      {[actions.personal, actions.forOrganization].map((option) =>
        option ? (
          <Button
            className="rounded-md"
            disabled={actions.opening}
            key={option.label}
            onClick={option.run}
            variant="outline"
          >
            {option.label}
          </Button>
        ) : null
      )}
      {actions.managed ? (
        <ConnectionActionsMenu actions={actions} source={source} />
      ) : null}
    </>
  );
}
