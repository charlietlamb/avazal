import { Badge } from "@avazal/ui/components/badge/badge";
import { Icon } from "@/ledger/components/icon/icon";
import type { PullRequestStatus } from "@/ledger/features/timeline/pull-request-history";
import { PULL_REQUEST_LOOK } from "@/ledger/features/timeline/pull-request-look";

export function PullRequestStatusChip({
  status,
}: {
  readonly status: PullRequestStatus;
}) {
  const { glyph, label, tone } = PULL_REQUEST_LOOK[status];
  return (
    <Badge
      className="gap-1.25 pl-1.5 text-ink-secondary"
      size="md"
      variant="chip"
    >
      <Icon className={tone} glyph={glyph} size={12} />
      {label}
    </Badge>
  );
}
