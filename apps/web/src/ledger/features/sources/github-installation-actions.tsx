import type { GitHubConnection } from "@/ledger/api/contract/github";
import { Button } from "@/ledger/components/controls/button";
import { GitHubInstallationMenu } from "@/ledger/features/sources/github-installation-menu";
import { useGitHubSetup } from "@/ledger/features/sources/use-github-setup";
import { useStartGitHub } from "@/ledger/features/sources/use-start-github";

export function GitHubInstallationActions({
  connection,
}: {
  readonly connection: GitHubConnection;
}) {
  const { block, manager } = useGitHubSetup();
  const reconnect = useStartGitHub();
  if (!manager) {
    return null;
  }
  const canReverify = block === undefined;
  const revoked = connection.status === "revoked";
  return (
    <>
      {canReverify && (revoked || connection.status === "disconnected") ? (
        <Button
          className="rounded-md"
          disabled={reconnect.isPending || reconnect.isSuccess}
          onClick={() =>
            reconnect.mutate(revoked ? undefined : connection.installationId)
          }
          variant="outline"
        >
          Reconnect
        </Button>
      ) : null}
      {revoked ? null : (
        <GitHubInstallationMenu
          canReverify={canReverify}
          connection={connection}
        />
      )}
    </>
  );
}
