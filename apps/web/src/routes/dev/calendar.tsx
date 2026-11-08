import { createFileRoute } from "@tanstack/react-router";
import { localToday } from "@/calendar/layout/calendar-layout";
import { CalendarScreen } from "@/calendar/layout/calendar-screen";
import {
  calendarPlace,
  placeSearch,
  validateCalendarSearch,
} from "@/calendar/layout/calendar-search";
import { useFixtureSidebarData } from "@/components/dev/hooks/use-fixture-sidebar-data";
import { FIXTURE_NOW } from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { NO_EDITS } from "@/components/dev/mail/fixtures/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail/fixtures/mail-fixtures";
import { PREVIEW_USER } from "@/components/dev/preview-user";
import { browserTimeZone } from "@/lib/browser-time-zone";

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
