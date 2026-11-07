import { staleReason } from "@avazal/scheduling/domain/taken-slots";
import { tagVariants } from "@avazal/ui/lib/styles/buttons/tag-variants";
import { cn } from "@avazal/ui/lib/utils";
import { CalendarBlankIcon, CalendarCheckIcon } from "@phosphor-icons/react";
import { HoldTimesMenu } from "@/components/mail/scheduling/hold-times-menu";
import type { OfferedSlot } from "@/mail/compose/meetings/proposed-slots";
import { useDraftHolds } from "@/mail/drafts/use-draft-holds";

export function OfferedTimes({
  className,
  draftId,
  offered,
}: {
  readonly className?: string;
  readonly draftId: string;
  readonly offered: readonly OfferedSlot[];
}) {
  const holds = useDraftHolds(draftId);
  const taken = offered.filter((item) => item.taken).map((item) => item.slot);
  return (
    <section aria-label="Times in this draft" className={className}>
      <div className="mb-1.5 flex h-7 items-center justify-between gap-3">
        <p className="text-ink-muted text-xs leading-4">
          {holds.held ? "Held on your calendar" : "Times in this draft"}
        </p>
        {holds.held ? null : (
          <HoldTimesMenu disabled={holds.placing} onPick={holds.place} />
        )}
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {offered.map(({ slot, taken: booked }) => {
          const state = holds.states.get(slot.label);
          const Icon = state === "Held" ? CalendarCheckIcon : CalendarBlankIcon;
          return (
            <li
              className={tagVariants({
                className: cn(
                  "tabular-nums",
                  booked ? "text-warning-ink line-through" : "text-ink-body"
                ),
              })}
              data-hold={state}
              key={slot.label}
            >
              <Icon aria-hidden className="size-3 shrink-0" />
              {slot.label}
              {state === "Released" ? (
                <span className="text-ink-muted">· released</span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {taken.length > 0 ? (
        <p className="mt-1.5 text-warning-ink text-xs leading-4">
          {staleReason(taken)}. Regenerate for new times.
        </p>
      ) : null}
    </section>
  );
}
