import type { Suggestion } from "@avazal/schema/scheduling";
import { CopyButton } from "@avazal/ui/components/copy-button";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { SLOTS_SHOWN, slotLabel } from "@/calendar/find-times";

export function FoundTimes({
  suggestion,
  timeZone,
}: {
  readonly suggestion: Suggestion;
  readonly timeZone: string;
}) {
  const shown = suggestion.slots.slice(0, SLOTS_SHOWN);
  const unknown = suggestion.unknownAttendees.join(", ");
  return (
    <div className="flex flex-col gap-2" data-found-times>
      {shown.length === 0 ? (
        <EmptyState
          description="Try a shorter meeting or another week."
          title="No free times"
        />
      ) : (
        <ul className="flex flex-col">
          {shown.map((slot) => {
            const label = slotLabel(slot, timeZone);
            return (
              <li
                className="flex h-8 items-center justify-between gap-2 rounded-md px-2 text-[13px] text-ink-body tabular-nums hover:bg-selected/60"
                key={slot.start}
              >
                {label}
                <CopyButton
                  label={`Copy ${label}`}
                  size="inline"
                  value={label}
                />
              </li>
            );
          })}
        </ul>
      )}
      {unknown === "" ? null : (
        <p className="text-pretty text-ink-faint text-xs leading-4">
          No calendar access for {unknown}, so their busy times aren't counted.
        </p>
      )}
    </div>
  );
}
