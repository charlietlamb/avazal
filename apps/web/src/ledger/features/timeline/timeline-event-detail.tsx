import type { EventView } from "@/ledger/api/contract/event";
import { TimelineMessage } from "@/ledger/features/timeline/timeline-message";
import { TimelinePullRequest } from "@/ledger/features/timeline/timeline-pull-request";

export function TimelineEventDetail({ event }: { readonly event: EventView }) {
  if (event.type === "github.pull_request.opened") {
    return <TimelinePullRequest event={event} />;
  }
  if (event.type === "slack.message.posted" && event.text) {
    return <TimelineMessage text={event.text} />;
  }
  return null;
}
