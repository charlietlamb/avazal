import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type GitHubConnection,
  isActiveInstallation,
} from "@/ledger/api/contract/github";
import { Menu } from "@/ledger/components/menu/menu";
import { ConnectionMenu } from "@/ledger/features/sources/connection-menu";
import { useStartGitHub } from "@/ledger/features/sources/use-start-github";
import { webUrl } from "@/ledger/lib/web-url";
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
  const manageUrl = webUrl(connection.manageUrl);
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
      {manageUrl ? (
        <Menu.Item
          render={
            <a href={manageUrl} rel="noreferrer" target="_blank">
              Manage on GitHub
            </a>
          }
        />
      ) : null}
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
