import { cn } from "@avazal/ui/lib/utils";
import type { EventView } from "@/ledger/api/contract/event";
import { useEventRow } from "@/ledger/features/event/use-event-row";
import {
  ACTIVITY_ROW,
  ActivityLine,
} from "@/ledger/features/people/activity-line";

export function ActivityRow({ event }: { readonly event: EventView }) {
  const row = useEventRow([event.id]);
  return (
    <button
      aria-current={row.selected || undefined}
      className={cn(ACTIVITY_ROW, row.className)}
      onClick={row.toggle}
      ref={row.ref}
      type="button"
    >
      <ActivityLine event={event} />
    </button>
  );
}
