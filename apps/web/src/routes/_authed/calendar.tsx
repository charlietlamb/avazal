import { browserTimeZone } from "@avazal/schema/zoned-time";
import { createFileRoute } from "@tanstack/react-router";
import { localToday } from "@/calendar/calendar-layout";
import { CalendarPage } from "@/calendar/calendar-page";
import { prefetchAroundPlace } from "@/calendar/calendar-queries";
import {
  calendarPlace,
  placeSearch,
  validateCalendarSearch,
} from "@/calendar/calendar-search";
import { queryClient } from "@/lib/query-client";

export const Route = createFileRoute("/_authed/calendar")({
  ssr: false,
  validateSearch: validateCalendarSearch,
  loaderDeps: ({ search }) => ({ date: search.date, view: search.view }),
  loader: ({ context, deps }) => {
    if (context.session !== "signedIn") {
      return;
    }
    const timeZone = browserTimeZone();
    const place = calendarPlace(deps, localToday(new Date(), timeZone));
    prefetchAroundPlace(queryClient, place, timeZone).catch(() => undefined);
  },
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
