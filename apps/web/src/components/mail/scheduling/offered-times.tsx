import { staleReason } from "@avazal/scheduling/domain/taken-slots";
import { tagVariants } from "@avazal/ui/lib/styles/buttons/tag-variants";
import { cn } from "@avazal/ui/lib/utils";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import type { OfferedSlot } from "@/mail/compose/meetings/proposed-slots";

export function OfferedTimes({
  className,
  offered,
}: {
  readonly className?: string;
  readonly offered: readonly OfferedSlot[];
}) {
  const taken = offered.filter((item) => item.taken).map((item) => item.slot);
  return (
    <section aria-label="Times in this draft" className={className}>
      <p className="mb-1.5 flex h-7 items-center text-ink-muted text-xs leading-4">
        Times in this draft
      </p>
      <ul className="flex flex-wrap gap-1.5">
        {offered.map(({ slot, taken: booked }) => (
          <li
            className={tagVariants({
              className: cn(
                "tabular-nums",
                booked ? "text-warning-ink line-through" : "text-ink-body"
              ),
            })}
            key={slot.label}
          >
            <CalendarBlankIcon aria-hidden className="size-3 shrink-0" />
            {slot.label}
          </li>
        ))}
      </ul>
      {taken.length > 0 ? (
        <p className="mt-1.5 text-warning-ink text-xs leading-4">
          {staleReason(taken)}. Regenerate for new times.
        </p>
      ) : null}
    </section>
  );
}
