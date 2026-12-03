import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { TaskActivityChange } from "@/components/tasks/comments/use-task-activity";

export type TimelineEntry = ChatMessage | TaskActivityChange;

export type PageEvent =
  | { readonly kind: "comment"; readonly message: ChatMessage }
  | {
      readonly kind: "changes";
      readonly changes: readonly [TaskActivityChange, ...TaskActivityChange[]];
    };

const BURST_MS = 5 * 60_000;

export const entryAt = (entry: TimelineEntry) =>
  "sentAt" in entry ? entry.sentAt : entry.at;

const joins = (event: PageEvent | undefined, change: TaskActivityChange) => {
  if (event?.kind !== "changes") {
    return false;
  }
  const [first] = event.changes;
  return (
    first.actor?.name === change.actor?.name &&
    change.at.getTime() - first.at.getTime() <= BURST_MS
  );
};

export const pageEvents = (entries: readonly TimelineEntry[]) => {
  const events: PageEvent[] = [];
  for (const entry of entries) {
    const last = events.at(-1);
    if ("sentAt" in entry) {
      events.push({ kind: "comment", message: entry });
    } else if (last?.kind === "changes" && joins(last, entry)) {
      events[events.length - 1] = {
        kind: "changes",
        changes: [...last.changes, entry],
      };
    } else {
      events.push({ kind: "changes", changes: [entry] });
    }
  }
  return events;
};
