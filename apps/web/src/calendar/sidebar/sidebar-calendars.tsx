import { CalendarView } from "@avazal/schema/calendar/api";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useCalendarSelection } from "@/calendar/events/use-calendar-selection";
import { CalendarToggleRow } from "@/calendar/sidebar/calendar-toggle-row";

const PLACEHOLDER_CALENDARS: readonly CalendarView[] = [
  "Charlie Lamb",
  "Focus",
  "Holds",
].map((summary, index) => ({
  id: CalendarView.fields.id.make(`placeholder-${index}`),
  accountId: CalendarView.fields.accountId.make("placeholder"),
  googleId: `placeholder-${index}`,
  summary,
  color: null,
  primary: index === 0,
  selected: true,
  timeZone: "UTC",
}));

const ignore = () => undefined;

export function SidebarCalendars() {
  const { calendars, toggle } = useCalendarSelection();
  return (
    <section
      aria-labelledby="sidebar-calendars-title"
      className="flex flex-col gap-px px-2 pt-1.5 pb-4"
      data-design="sidebar-calendars"
    >
      <div className="flex h-7 shrink-0 items-center px-2">
        <h2
          className="font-medium text-ink-faint text-xs"
          id="sidebar-calendars-title"
        >
          My calendars
        </h2>
      </div>
      <SkeletonScope loading={calendars === undefined}>
        <SidebarMenu className="gap-px">
          {(calendars ?? PLACEHOLDER_CALENDARS).map((calendar) => (
            <CalendarToggleRow
              calendar={calendar}
              key={calendar.id}
              onToggle={calendars === undefined ? ignore : toggle}
            />
          ))}
        </SidebarMenu>
      </SkeletonScope>
    </section>
  );
}
