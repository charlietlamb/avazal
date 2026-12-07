import type { EventView } from "@/ledger/api/contract/event";
import { eventTitle } from "@/ledger/features/event/event-title";
import { plainMessage } from "@/ledger/features/timeline/message-segments";
import { eventSource } from "@/ledger/features/timeline/timeline-event-actor";

const LINE_LIMIT = 90;

export const eventLine = (event: EventView) => {
  if (eventSource(event) !== "slack") {
    return eventTitle(event);
  }
  const first = event.text?.trim().split("\n")[0];
  const line = first === undefined ? event.title : plainMessage(first);
  return line.length > LINE_LIMIT ? `${line.slice(0, LINE_LIMIT)}…` : line;
};
