import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { CALENDAR_VIEWS, type CalendarView } from "@/calendar/calendar-range";

const VIEW_LABEL: Record<CalendarView, string> = {
  day: "Day",
  week: "Week",
  month: "Month",
};

export function CalendarViewSwitch({
  onView,
  view,
}: {
  readonly onView: (view: CalendarView) => void;
  readonly view: CalendarView;
}) {
  return (
    <Tabs aria-label="Calendar view" size="md" variant="segmented">
      {CALENDAR_VIEWS.map((candidate) => (
        <Tabs.Tab
          active={candidate === view}
          key={candidate}
          onClick={() => onView(candidate)}
        >
          {VIEW_LABEL[candidate]}
        </Tabs.Tab>
      ))}
    </Tabs>
  );
}
