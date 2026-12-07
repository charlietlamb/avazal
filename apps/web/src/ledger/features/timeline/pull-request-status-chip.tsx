import { Badge } from "@avazal/ui/components/badge/badge";
import {
  GITHUB_STATE,
  type PullRequestStatus,
} from "@/ledger/components/state-icon/github-state";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";

export function PullRequestStatusChip({
  status,
}: {
  readonly status: PullRequestStatus;
}) {
  return (
    <Badge
      className="gap-1.25 pl-1 text-ink-secondary"
      size="md"
      variant="chip"
    >
      <StateIcon state={`pr-${status}`} />
      {GITHUB_STATE[`pr-${status}`].label}
    </Badge>
  );
}
