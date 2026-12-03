import { createFileRoute } from "@tanstack/react-router";
import { prefetchAroundPlace } from "@/calendar/calendar-queries";
import { localToday } from "@/calendar/layout/calendar-layout";
import { CalendarPage } from "@/calendar/layout/calendar-page";
import {
  calendarPlace,
  placeSearch,
  validateCalendarSearch,
} from "@/calendar/layout/calendar-search";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { queryClient } from "@/query-client";
import { requireFeature } from "@/workspace-features/require-feature";

export const Route = createFileRoute("/_authed/calendar")({
  validateSearch: validateCalendarSearch,
  loaderDeps: ({ search }) => ({ date: search.date, view: search.view }),
  ssr: false,
  beforeLoad: ({ context }) => requireFeature(context.session, "calendar"),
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
