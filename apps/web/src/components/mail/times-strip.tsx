import { staleReason } from "@avazal/scheduling/taken-slots";
import { Button } from "@avazal/ui/components/button";
import { tagVariants } from "@avazal/ui/lib/tag-variants";
import { cn } from "@avazal/ui/lib/utils";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import type { OfferedSlot } from "@/mail/proposed-slots";
import { useCalendarGrant } from "@/settings/use-calendar-grant";

function NoTimes({ className }: { readonly className?: string }) {
  const { connected, connect } = useCalendarGrant();
  if (connected === undefined) {
    return null;
  }
  return (
    <section
      aria-label="Times in this draft"
      className={cn("flex items-center gap-3", className)}
    >
      <p className="text-ink-muted text-xs leading-4">
        {connected
          ? "No free time in the window they asked for."
          : "Connect Calendar to offer real times in this draft."}
      </p>
      {connected ? null : (
        <Button
          disabled={connect === undefined}
          onClick={connect}
          size="mail"
          type="button"
          variant="line"
        >
          <CalendarBlankIcon />
          Connect Calendar
        </Button>
      )}
    </section>
  );
}

export function TimesStrip({
  className,
  missing,
  offered,
}: {
  readonly className?: string;
  readonly missing: boolean;
  readonly offered: readonly OfferedSlot[];
}) {
  if (missing) {
    return <NoTimes className={className} />;
  }
  if (offered.length === 0) {
    return null;
  }
  const taken = offered.filter((item) => item.taken).map((item) => item.slot);
  return (
    <section aria-label="Times in this draft" className={className}>
      <p className="mb-1.5 text-ink-muted text-xs leading-4">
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
