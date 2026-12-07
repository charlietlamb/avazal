import { Badge } from "@avazal/ui/components/badge/badge";
import type { PullRequestStatus } from "@/ledger/components/state-icon/github-state";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";

const LABEL: Readonly<Record<PullRequestStatus, string>> = {
  open: "Open",
  draft: "Draft",
  merged: "Merged",
  closed: "Closed",
};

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
      {LABEL[status]}
    </Badge>
  );
}
