import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { ThreadLineHeader } from "@/ledger/features/timeline/thread-line-header";
import { ThreadMarker } from "@/ledger/features/timeline/thread-marker";
import { TimelinePullRequest } from "@/ledger/features/timeline/timeline-pull-request";

export function ThreadPullRequestLine({
  event,
  state,
}: {
  readonly event: EventView;
  readonly state: ChainState;
}) {
  return (
    <li className="relative flex gap-3.5 py-1.75">
      <ThreadMarker event={event} />
      <div className="flex min-w-0 grow basis-0 flex-col pt-0.5">
        <ThreadLineHeader event={event}>opened a pull request</ThreadLineHeader>
        <TimelinePullRequest event={event} state={state} />
      </div>
    </li>
  );
}
