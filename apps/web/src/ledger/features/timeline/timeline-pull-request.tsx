import type { EventView } from "@/ledger/api/contract/event";
import { externalGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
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
    <div className="mt-2 flex flex-col gap-1 rounded-md py-2.5 pr-2 pl-3 shadow-[inset_0_0_0_1px_var(--color-border)]">
      <div className="flex h-6 items-center gap-2">
        <Icon
          className="text-ink"
          glyph={PULL_REQUEST_LOOK[status].glyph}
          size={14}
        />
        <TruncatedText className="grow basis-0 font-medium text-ink text-label/4.5">
          {event.title}
        </TruncatedText>
        <PullRequestStatusChip status={status} />
        {event.url?.startsWith("https://") ? (
          <a
            aria-label="Open on GitHub"
            className="flex size-6 shrink-0 items-center justify-center rounded-sm text-icon outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
            href={event.url}
            rel="noreferrer"
            target="_blank"
          >
            <Icon glyph={externalGlyph} size={12} />
          </a>
        ) : null}
      </div>
      <PullRequestMeta data={event.data} />
    </div>
  );
}
