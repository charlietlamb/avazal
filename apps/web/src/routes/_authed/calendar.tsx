import { browserTimeZone, parseLocalDate } from "@avazal/schema/zoned-time";
import { createFileRoute } from "@tanstack/react-router";
import { localToday } from "@/calendar/calendar-layout";
import { CalendarPage } from "@/calendar/calendar-page";

const WEEK = /^\d{4}-\d{2}-\d{2}$/;

export const Route = createFileRoute("/_authed/calendar")({
  ssr: false,
  validateSearch: (search: {
    readonly week?: unknown;
  }): { readonly week?: string } =>
    typeof search.week === "string" && WEEK.test(search.week)
      ? { week: search.week }
      : {},
  component: CalendarRoute,
});

function CalendarRoute() {
  const { week } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <CalendarPage
      onWeek={(next) =>
        navigate({ search: next === undefined ? {} : { week: next } })
      }
      start={
        week === undefined
          ? localToday(new Date(), browserTimeZone())
          : parseLocalDate(week)
      }
    />
  );
}
