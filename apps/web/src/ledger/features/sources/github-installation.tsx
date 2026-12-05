import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { plural } from "@avazal/ui/lib/text/plural";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  type GitHubConnection,
  isActiveInstallation,
} from "@/ledger/api/contract/github";
import { Button } from "@/ledger/components/controls/button";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import { GITHUB_STATUS } from "@/ledger/features/sources/github-connection-state";
import { GitHubReverifyButton } from "@/ledger/features/sources/github-reverify-button";
import {
  disconnectGitHubMutation,
  githubStatusOptions,
} from "@/ledger/queries/github-queries";

export function GitHubInstallation({
  connection,
  manager,
  canReverify,
}: {
  readonly connection: GitHubConnection;
  readonly manager: boolean;
  readonly canReverify: boolean;
}) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const disconnect = useMutation({
    ...disconnectGitHubMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: githubStatusOptions().queryKey,
      }),
  });
  const active = isActiveInstallation(connection);

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-border-subtle border-t px-4 py-2.5">
      <div className="min-w-0 grow">
        {active ? (
          <Link
            className="break-all font-medium text-ink text-label/4.5 outline-none hover:underline focus-visible:underline"
            params={{ installationId: connection.installationId }}
            to="/sources/github/$installationId"
          >
            {connection.account}
          </Link>
        ) : (
          <div className="break-all font-medium text-ink text-label/4.5">
            {connection.account}
          </div>
        )}
        <div className="text-ink-muted text-xs/4">
          {plural(connection.repositories, "repository", "repositories")}
          {" · "}
          <span
            className={
              connection.status === "error" ? "text-destructive" : undefined
            }
          >
            {GITHUB_STATUS[connection.status]}
          </span>
        </div>
      </div>
      {manager && connection.status !== "revoked" ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <a
            className={cn(BUTTON_BASE, BUTTON_VARIANT.outline)}
            href={connection.manageUrl}
            rel="noreferrer"
            target="_blank"
          >
            Manage on GitHub
          </a>
          {canReverify ? (
            <GitHubReverifyButton
              installationId={connection.installationId}
              label={active ? "Verify repository access" : "Reconnect GitHub"}
            />
          ) : null}
          {active ? (
            <Button onClick={() => setConfirming(true)} variant="ghost">
              Disconnect
            </Button>
          ) : null}
        </div>
      ) : null}
      {confirming ? (
        <ConfirmDialog
          confirmLabel="Disconnect"
          description={`Avazal will stop receiving events from ${connection.account}. This won’t uninstall the app on GitHub or delete past events.`}
          onClose={() => setConfirming(false)}
          onConfirm={() => disconnect.mutateAsync(connection.installationId)}
          open
          title={`Disconnect ${connection.account}?`}
          tone="destructive"
        />
      ) : null}
    </li>
  );
}
