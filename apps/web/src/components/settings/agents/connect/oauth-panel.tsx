import { accessKindOf } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { Button } from "@avazal/ui/components/buttons/button";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { ConnectState } from "@/agents/connect-step";
import { PendingNote } from "@/components/settings/agents/connect/pending-note";
import { agentDirectoryKey } from "@/tasks/agents/agent-directory";

const LINK =
  "min-w-0 flex-1 rounded-xs font-medium text-ink-muted text-xs leading-4 outline-none transition-colors hover:text-ink focus-visible:text-ink focus-visible:underline";

export function OAuthPanel({
  list,
  onCancel,
  onClose,
  onSignIn,
  state,
}: {
  readonly list: readonly Connection[];
  readonly onCancel: () => void;
  readonly onClose: () => void;
  readonly onSignIn: () => void;
  readonly state: ConnectState;
}) {
  const queryClient = useQueryClient();
  const { harness, waiting } = state;
  const { name } = HARNESS_INFO[harness];
  const known = new Set(waiting?.known);
  const arrived =
    waiting === null
      ? undefined
      : list.find(
          (connection) =>
            !known.has(connection.id) &&
            connection.harness === harness &&
            accessKindOf(connection.access) === "oauth"
        );
  const connectedId = arrived?.id;
  useEffect(() => {
    if (connectedId !== undefined) {
      queryClient.invalidateQueries({ queryKey: agentDirectoryKey });
    }
  }, [connectedId, queryClient]);
  if (arrived !== undefined) {
    return (
      <>
        <PendingNote title={`Connected as ${arrived.principal}`} tone="ok">
          Runs you start on {name} use your {name} account.
        </PendingNote>
        <footer className="flex justify-end">
          <Button onClick={onClose} size="mail" variant="default">
            Done
          </Button>
        </footer>
      </>
    );
  }
  if (waiting === null) {
    return (
      <footer className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-ink-faint text-xs leading-4">
          Opens {name} in a new tab to sign in.
        </span>
        <Button onClick={onSignIn} size="mail" variant="default">
          {routeCopy(harness, "oauth").action}
        </Button>
      </footer>
    );
  }
  return (
    <>
      <PendingNote title={`Waiting for ${name}`}>
        Finish signing in on the tab we opened.
      </PendingNote>
      <footer className="flex items-center gap-2">
        <a
          className={LINK}
          href={waiting.url}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open sign-in again ↗
        </a>
        <Button onClick={onCancel} size="mail" variant="line">
          Cancel
        </Button>
      </footer>
    </>
  );
}
