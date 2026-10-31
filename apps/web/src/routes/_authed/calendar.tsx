import { browserTimeZone } from "@avazal/schema/zoned-time";
import { createFileRoute } from "@tanstack/react-router";
import { localToday } from "@/calendar/calendar-layout";
import { CalendarPage } from "@/calendar/calendar-page";
import {
  calendarPlace,
  placeSearch,
  validateCalendarSearch,
} from "@/calendar/calendar-search";

export const Route = createFileRoute("/_authed/calendar")({
  ssr: false,
  validateSearch: validateCalendarSearch,
  component: CalendarRoute,
});

function CalendarRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = localToday(new Date(), browserTimeZone());
  const place = calendarPlace(search, today);
  return (
    <CalendarPage
      date={place.date}
      eventId={search.event ?? null}
      onPlace={(next) => navigate({ search: placeSearch(next, today) })}
      onSelectEvent={(event) =>
        navigate({
          search: {
            ...placeSearch(place, today),
            ...(event === null ? {} : { event }),
          },
        })
      }
      view={place.view}
    />
  );
}
