import type { Source } from "@/ledger/api/contract/source";
import { DisableGitHubWebhook } from "@/ledger/features/sources/disable-github-webhook";
import { ReconnectButton } from "@/ledger/features/sources/reconnect-button";

export interface SourceActions {
  readonly canDisableGitHub: boolean;
  readonly manualBlocked: boolean;
}

export function SourceConnectionActions({
  actions,
  source,
}: {
  readonly actions: SourceActions;
  readonly source: Source;
}) {
  const github = source.kind === "github";
  if (github && actions.canDisableGitHub && source.enabled) {
    return <DisableGitHubWebhook source={source} />;
  }
  if (source.status === "disconnected" && !(github && actions.manualBlocked)) {
    return <ReconnectButton sourceId={source.id} />;
  }
  return null;
}
