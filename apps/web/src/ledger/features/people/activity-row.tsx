import type { EventView } from "@/ledger/api/contract/event";
import { EventRowButton } from "@/ledger/features/event/event-row-button";
import {
  ACTIVITY_ROW,
  ActivityLine,
} from "@/ledger/features/people/activity-line";

export function ActivityRow({ event }: { readonly event: EventView }) {
  return (
    <EventRowButton className={ACTIVITY_ROW} ids={[event.id]}>
      <ActivityLine event={event} />
    </EventRowButton>
  );
}
