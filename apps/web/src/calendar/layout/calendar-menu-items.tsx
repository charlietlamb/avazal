import type { LocalDate } from "@avazal/schema/time/zoned-time";
import type { ModKey } from "@avazal/ui/lib/keyboard/key-glyphs";
import {
  CalendarDotIcon,
  CalendarPlusIcon,
  SquaresFourIcon,
} from "@phosphor-icons/react";
import {
  CALENDAR_VIEWS,
  type CalendarPlace,
  type CalendarView,
} from "@/calendar/calendar-range";
import { commandItem } from "@/command-menu/command-item";
import type { CommandMenuItem } from "@/command-menu/command-menu-types";
import { CommandMenuIcon } from "@/components/shell/command-menu/command-menu-icon";
import { hintOf } from "@/keyboard/keyboard-store";
import { type ShortcutId, shortcutOf } from "@/keyboard/shortcuts";

const VIEW_COMMAND: Record<CalendarView, ShortcutId> = {
  day: "calendar.day",
  week: "calendar.week",
  month: "calendar.month",
};

const shortcutItem =
  (mod: ModKey) =>
  (id: ShortcutId, icon: CommandMenuItem["icon"], onSelect: () => void) =>
    commandItem({
      app: "calendar",
      key: id,
      label: shortcutOf(id).label,
      hint: hintOf(id, mod),
      icon,
      onSelect,
    });

export const calendarMenuItems = ({
  date,
  mod,
  onNewEvent,
  onPlace,
  today,
  view,
}: CalendarPlace & {
  readonly mod: ModKey;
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
  shortcutItem(mod)(
    "calendar.today",
    <CommandMenuIcon icon={CalendarDotIcon} />,
    () => onPlace({ view, date: today })
  ),
  ...CALENDAR_VIEWS.map((candidate) =>
    shortcutItem(mod)(
      VIEW_COMMAND[candidate],
      <CommandMenuIcon icon={SquaresFourIcon} />,
      () => onPlace({ view: candidate, date })
    )
  ),
];
