import type { EventView } from "@/ledger/api/contract/event";
import { externalGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { PullRequestCard } from "@/ledger/features/timeline/pull-request-card";
import { pullRequestStatus } from "@/ledger/features/timeline/pull-request-history";
import { PULL_REQUEST_LOOK } from "@/ledger/features/timeline/pull-request-look";
import { PullRequestMeta } from "@/ledger/features/timeline/pull-request-meta";
import { PullRequestStatusChip } from "@/ledger/features/timeline/pull-request-status-chip";

export function TimelinePullRequest({
  event,
  events,
}: {
  readonly event: EventView;
  readonly events: readonly EventView[];
}) {
  const status = pullRequestStatus(event, events);
  return (
    <PullRequestCard
      className="mt-2 flex flex-col gap-1 rounded-md py-2.5 pr-2 pl-3 shadow-[inset_0_0_0_1px_var(--color-border)]"
      url={event.url}
    >
      <div className="flex h-6 items-center gap-2">
        <Icon
          className="text-ink"
          glyph={PULL_REQUEST_LOOK[status].glyph}
          size={14}
        />
        <span className="min-w-0 grow basis-0 truncate font-medium text-ink text-label/4.5">
          {event.title}
        </span>
        <PullRequestStatusChip status={status} />
        {event.url?.startsWith("https://") ? (
          <span
            aria-hidden
            className="flex size-6 shrink-0 items-center justify-center text-icon"
          >
            <Icon glyph={externalGlyph} size={12} />
          </span>
        ) : null}
      </div>
      <PullRequestMeta data={event.data} />
    </PullRequestCard>
  );
}
