import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { TimelineMessage } from "@/ledger/features/timeline/timeline-message";
import { TimelinePullRequest } from "@/ledger/features/timeline/timeline-pull-request";

export function TimelineEventDetail({
  event,
  state,
}: {
  readonly event: EventView;
  readonly state?: ChainState;
}) {
  if (event.type === "github.pull_request.opened" && state) {
    return <TimelinePullRequest event={event} state={state} />;
  }
  if (event.type === "slack.message.posted" && event.text) {
    return <TimelineMessage text={event.text} />;
  }
  return null;
}
