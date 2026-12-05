import type { Source } from "@/ledger/api/contract/source";
import { ReconnectButton } from "@/ledger/features/sources/reconnect-button";
import {
  canRetireGithubWebhook,
  RetireGitHubWebhook,
} from "@/ledger/features/sources/retire-github-webhook";

export function SourceConnectionActions({
  source,
}: {
  readonly source: Source;
}) {
  if (source.retired) {
    return null;
  }
  if (canRetireGithubWebhook(source)) {
    return <RetireGitHubWebhook source={source} />;
  }
  if (source.status === "disconnected") {
    return <ReconnectButton sourceId={source.id} />;
  }
  return null;
}
