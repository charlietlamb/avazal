import type { Suggestion } from "@avazal/schema/scheduling";
import { CopyButton } from "@avazal/ui/components/copy-button";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { List } from "@avazal/ui/components/list";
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
        <EmptyState variant="boxed">
          <EmptyState.Content>
            <EmptyState.Title>No free times</EmptyState.Title>
            <EmptyState.Description>
              Try a shorter meeting or another week.
            </EmptyState.Description>
          </EmptyState.Content>
        </EmptyState>
      ) : (
        <List>
          {shown.map((slot) => {
            const label = slotLabel(slot, timeZone);
            return (
              <List.Row
                className="h-8 gap-2 px-2 hover:bg-selected/60"
                key={slot.start}
              >
                <List.Text className="text-ink-body tabular-nums leading-5">
                  {label}
                </List.Text>
                <List.Actions reveal="always">
                  <CopyButton
                    label={`Copy ${label}`}
                    size="inline"
                    value={label}
                  />
                </List.Actions>
              </List.Row>
            );
          })}
        </List>
      )}
      {unknown === "" ? null : (
        <p className="text-pretty text-ink-faint text-xs leading-4">
          No calendar access for {unknown}, so their busy times aren't counted.
        </p>
      )}
    </div>
  );
}
