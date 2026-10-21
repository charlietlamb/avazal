import { browserTimeZone } from "@avazal/schema/zoned-time";
import { createFileRoute } from "@tanstack/react-router";
import { localDateFromKey, localToday } from "@/calendar/calendar-layout";
import { CalendarPage } from "@/calendar/calendar-page";

export const Route = createFileRoute("/_authed/calendar")({
  ssr: false,
  validateSearch: (search: {
    readonly week?: unknown;
  }): { readonly week?: string } =>
    typeof search.week === "string" && localDateFromKey(search.week)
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
        (week === undefined ? undefined : localDateFromKey(week)) ??
        localToday(new Date(), browserTimeZone())
      }
    />
  );
}
