import type { Source } from "@/ledger/api/contract/source";
import { ReconnectButton } from "@/ledger/features/sources/reconnect-button";
import {
  canRetireGithubWebhook,
  RetireGitHubWebhook,
} from "@/ledger/features/sources/retire-github-webhook";

export interface SourceActions {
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
  if (source.retired) {
    return null;
  }
  if (canRetireGithubWebhook(source)) {
    return <RetireGitHubWebhook source={source} />;
  }
  if (source.status === "disconnected" && !(github && actions.manualBlocked)) {
    return <ReconnectButton sourceId={source.id} />;
  }
  return null;
}
