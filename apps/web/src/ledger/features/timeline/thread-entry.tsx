import type { EventView } from "@/ledger/api/contract/event";
import { isEmail } from "@/ledger/features/log/event-channel";
import type { TimelineEntry } from "@/ledger/features/timeline/collapse-events";
import { ThreadAskLine } from "@/ledger/features/timeline/thread-ask-line";
import { ThreadEventLine } from "@/ledger/features/timeline/thread-event-line";
import { ThreadMessageLine } from "@/ledger/features/timeline/thread-message-line";
import { ThreadPullRequestLine } from "@/ledger/features/timeline/thread-pull-request-line";
import { ThreadRun } from "@/ledger/features/timeline/thread-run";

export function ThreadEntry({
  askId,
  entry,
  events,
  onExpand,
  checks,
}: {
  readonly askId: string | undefined;
  readonly entry: TimelineEntry;
  readonly events: readonly EventView[];
  readonly onExpand: (run: readonly EventView[]) => void;
  readonly checks: ReadonlyMap<string, string>;
}) {
  if (entry.kind === "run") {
    return (
      <ThreadRun
        events={entry.events}
        onExpand={() => onExpand(entry.events)}
      />
    );
  }
  const { event } = entry;
  if (event.id === askId) {
    return <ThreadAskLine event={event} />;
  }
  if (event.type === "github.pull_request.opened") {
    return (
      <ThreadPullRequestLine checks={checks.get(event.subject)} event={event} />
    );
  }
  if (event.type === "slack.message.posted" || isEmail(event)) {
    return <ThreadMessageLine event={event} />;
  }
  return <ThreadEventLine event={event} events={events} />;
}
