import type { LocalDate } from "@avazal/schema/zoned-time";
import {
  CalendarDotIcon,
  CalendarPlusIcon,
  SquaresFourIcon,
} from "@phosphor-icons/react";
import type { CalendarPlace } from "@/calendar/calendar-header";
import { CALENDAR_VIEWS, type CalendarView } from "@/calendar/calendar-range";
import { commandItem } from "@/command-menu/command-item";
import type { CommandMenuItem } from "@/command-menu/command-menu-types";
import { CommandMenuIcon } from "@/components/shell/command-menu-icon";

const VIEW_COMMAND: Record<CalendarView, string> = {
  day: "Day view",
  week: "Week view",
  month: "Month view",
};

export const calendarMenuItems = ({
  date,
  onNewEvent,
  onPlace,
  today,
  view,
}: CalendarPlace & {
  readonly onNewEvent: () => void;
  readonly onPlace: (place: CalendarPlace) => void;
  readonly today: LocalDate;
}): readonly CommandMenuItem[] => [
  commandItem({
    app: "calendar",
    key: "calendar:new",
    label: "New event",
    hint: null,
    icon: <CommandMenuIcon icon={CalendarPlusIcon} />,
    onSelect: onNewEvent,
  }),
  commandItem({
    app: "calendar",
    key: "calendar:today",
    label: "Go to today",
    hint: null,
    icon: <CommandMenuIcon icon={CalendarDotIcon} />,
    onSelect: () => onPlace({ view, date: today }),
  }),
  ...CALENDAR_VIEWS.map((candidate) =>
    commandItem({
      app: "calendar",
      key: `calendar:${candidate}`,
      label: VIEW_COMMAND[candidate],
      hint: null,
      icon: <CommandMenuIcon icon={SquaresFourIcon} />,
      onSelect: () => onPlace({ view: candidate, date }),
    })
  ),
];
