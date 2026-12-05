import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type GitHubConnection,
  isActiveInstallation,
} from "@/ledger/api/contract/github";
import { Menu } from "@/ledger/components/menu/menu";
import { ConnectionMenu } from "@/ledger/features/sources/connection-menu";
import { useStartGitHub } from "@/ledger/features/sources/use-start-github";
import {
  disconnectGitHubMutation,
  githubStatusOptions,
} from "@/ledger/queries/github-queries";

export function GitHubInstallationMenu({
  canReverify,
  connection,
}: {
  readonly canReverify: boolean;
  readonly connection: GitHubConnection;
}) {
  const queryClient = useQueryClient();
  const reverify = useStartGitHub();
  const disconnect = useMutation({
    ...disconnectGitHubMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: githubStatusOptions().queryKey,
      }),
  });
  const active = isActiveInstallation(connection);
  return (
    <ConnectionMenu
      consequence="This won’t uninstall the app on GitHub or delete past events."
      name={connection.account}
      onDisconnect={
        active
          ? () => disconnect.mutateAsync(connection.installationId)
          : undefined
      }
    >
      <Menu.Item
        render={
          <a href={connection.manageUrl} rel="noreferrer" target="_blank">
            Manage on GitHub
          </a>
        }
      />
      {active && canReverify ? (
        <Menu.Item
          disabled={reverify.isPending || reverify.isSuccess}
          onClick={() => reverify.mutate(connection.installationId)}
        >
          Re-verify access
        </Menu.Item>
      ) : null}
    </ConnectionMenu>
  );
}
