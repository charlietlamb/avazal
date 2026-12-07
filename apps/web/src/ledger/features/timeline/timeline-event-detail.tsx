import type { EventView } from "@/ledger/api/contract/event";
import { isEmail } from "@/ledger/features/log/event-channel";
import { TimelineMessage } from "@/ledger/features/timeline/timeline-message";
import { TimelinePullRequest } from "@/ledger/features/timeline/timeline-pull-request";

export function TimelineEventDetail({
  event,
  events,
}: {
  readonly event: EventView;
  readonly events: readonly EventView[];
}) {
  if (event.type === "github.pull_request.opened") {
    return <TimelinePullRequest event={event} events={events} />;
  }
  if ((event.type === "slack.message.posted" || isEmail(event)) && event.text) {
    return <TimelineMessage text={event.text} />;
  }
  return null;
}
