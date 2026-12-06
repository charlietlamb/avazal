import { cn } from "@avazal/ui/lib/utils";
import type { EventView } from "@/ledger/api/contract/event";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { eventPerson } from "@/ledger/features/log/event-person";
import { eventSource } from "@/ledger/features/timeline/timeline-event-actor";

export function ThreadMarker({
  event,
  ringed = false,
}: {
  readonly event: EventView;
  readonly ringed?: boolean;
}) {
  const person = eventPerson(event);
  return (
    <div
      aria-hidden
      className={cn(
        "flex size-5.75 shrink-0 items-center justify-center rounded-panel bg-panel",
        ringed
          ? "shadow-[inset_0_0_0_1px_var(--color-edge)]"
          : "shadow-[inset_0_0_0_1px_var(--color-border)]"
      )}
    >
      {person ? (
        <PersonAvatar person={person} size={15} />
      ) : (
        <SourceIcon kind={eventSource(event)} size={11} />
      )}
    </div>
  );
}
