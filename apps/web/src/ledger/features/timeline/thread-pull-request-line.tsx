import type { EventView } from "@/ledger/api/contract/event";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { ThreadChecks } from "@/ledger/features/timeline/thread-checks";
import { ThreadLineHeader } from "@/ledger/features/timeline/thread-line-header";
import { ThreadMarker } from "@/ledger/features/timeline/thread-marker";

export function ThreadPullRequestLine({
  event,
  checks,
}: {
  readonly event: EventView;
  readonly checks: string | undefined;
}) {
  return (
    <li className="relative flex gap-3.5 py-1.75">
      <ThreadMarker event={event} />
      <div className="flex min-w-0 grow basis-0 flex-col gap-2 pt-0.5">
        <ThreadLineHeader event={event}>opened a pull request</ThreadLineHeader>
        <div className="flex h-10 w-115 max-w-full shrink-0 items-center gap-2.5 rounded-md bg-fill-card px-3 shadow-[inset_0_0_0_0.5px_var(--color-line-strong)]">
          <span className="shrink-0 text-ink-faint text-label/4.5">
            {`#${String(event.data?.number)}`}
          </span>
          <TruncatedText className="grow basis-0 font-medium text-ink text-label/4.5">
            {event.title}
          </TruncatedText>
          {checks === undefined ? null : <ThreadChecks conclusion={checks} />}
        </div>
      </div>
    </li>
  );
}
