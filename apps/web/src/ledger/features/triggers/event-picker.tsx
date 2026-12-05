import { Combobox } from "@base-ui/react/combobox";
import type { RefObject } from "react";
import type { TriggerWhen } from "@/ledger/api/contract/trigger";
import {
  chevronDownGlyph,
  searchGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import {
  type EventGroup,
  groupEvents,
} from "@/ledger/features/triggers/event-group";
import { EventPickerItem } from "@/ledger/features/triggers/event-picker-item";
import { EventSources } from "@/ledger/features/triggers/event-sources";
import { eventsLabel } from "@/ledger/features/triggers/events-label";

export function EventPicker({
  events,
  value,
  onValueChange,
  anchor,
}: {
  readonly anchor: RefObject<HTMLElement | null>;
  readonly events: readonly TriggerWhen[];
  readonly onValueChange: (ids: string[]) => void;
  readonly value: readonly string[];
}) {
  const selected = events.filter((event) => value.includes(event.id));
  return (
    <Combobox.Root<TriggerWhen, true>
      autoHighlight
      isItemEqualToValue={(item, current) => item.id === current.id}
      items={groupEvents(events)}
      itemToStringLabel={(event) => event.label}
      itemToStringValue={(event) => event.id}
      multiple
      onValueChange={(next) => onValueChange(next.map((event) => event.id))}
      value={selected}
    >
      <Combobox.Trigger
        aria-label="Trigger events"
        className="flex h-6.5 cursor-default items-center gap-1.5 rounded-[7px] bg-chip px-2 outline-none"
      >
        <EventSources events={selected} />
        <span className="font-medium text-ink text-xs/4">
          {eventsLabel(selected)}
        </span>
        <Icon className="text-icon" glyph={chevronDownGlyph} size={11} />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner
          align="start"
          alignOffset={2}
          anchor={anchor}
          sideOffset={6}
        >
          <Combobox.Popup className="flex w-75 flex-col rounded-lg bg-menu p-1 font-display shadow-[inset_0_0_0_0.5px_var(--color-edge),0_16px_40px_#00000073] outline-none">
            <div className="flex h-8.5 shrink-0 items-center gap-2 px-2">
              <Icon className="text-icon" glyph={searchGlyph} size={13} />
              <Combobox.Input
                className="min-w-0 grow bg-transparent text-ink text-label/4.5 outline-none placeholder:text-ink-faint"
                placeholder="Search triggers"
              />
            </div>
            <Combobox.List>
              {(group: EventGroup) => (
                <Combobox.Group items={group.items} key={group.value}>
                  <Combobox.GroupLabel className="flex h-7 shrink-0 items-center px-2 pt-1 font-medium text-ink-faint text-xs/4">
                    {group.value}
                  </Combobox.GroupLabel>
                  <Combobox.Collection>
                    {(event: TriggerWhen) => (
                      <EventPickerItem event={event} key={event.id} />
                    )}
                  </Combobox.Collection>
                </Combobox.Group>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
