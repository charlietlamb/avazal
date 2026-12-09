import {
  type ConnectionSource,
  isGithubApp,
} from "@/ledger/api/contract/source";
import { GitHubScopeDialog } from "@/ledger/features/sources/github-scope-dialog";
import { TargetsDialog } from "@/ledger/features/sources/targets-dialog";

export function ConnectionScopeDialog({
  source,
  organization,
  ...dialog
}: {
  readonly confirmLabel: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly open: boolean;
  readonly organization?: boolean;
  readonly source: ConnectionSource;
}) {
  return isGithubApp(source) ? (
    <GitHubScopeDialog source={source} {...dialog} />
  ) : (
    <TargetsDialog organization={organization} source={source} {...dialog} />
  );
}
