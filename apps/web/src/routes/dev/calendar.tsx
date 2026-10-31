import { browserTimeZone } from "@avazal/schema/zoned-time";
import { createFileRoute } from "@tanstack/react-router";
import { localToday } from "@/calendar/calendar-layout";
import { CalendarScreen } from "@/calendar/calendar-screen";
import {
  calendarPlace,
  placeSearch,
  validateCalendarSearch,
} from "@/calendar/calendar-search";
import { FIXTURE_NOW } from "@/components/dev/mail-fixture-builders";
import { NO_EDITS } from "@/components/dev/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail-fixtures";
import { PREVIEW_USER } from "@/components/dev/preview-user";
import { useFixtureSidebarData } from "@/components/dev/use-fixture-sidebar-data";

const INBOX_VIEW = { tab: "needs_reply" } as const;

export const Route = createFileRoute("/dev/calendar")({
  validateSearch: validateCalendarSearch,
  component: DevCalendarRoute,
});

function DevCalendarRoute() {
  useFixtureSidebarData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = localToday(FIXTURE_NOW, browserTimeZone());
  const place = calendarPlace(search, today);
  const inbox = fixtureInbox("default", INBOX_VIEW, NO_EDITS);
  return (
    <CalendarScreen
      date={place.date}
      eventId={search.event ?? null}
      now={FIXTURE_NOW}
      onPlace={(next) => navigate({ search: placeSearch(next, today) })}
      onSelectEvent={(event) =>
        navigate({
          search: {
            ...placeSearch(place, today),
            ...(event === null ? {} : { event }),
          },
        })
      }
      page={inbox.status === "ready" ? inbox.page : null}
      user={PREVIEW_USER}
      view={place.view}
    />
  );
}
