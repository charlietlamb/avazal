import { createFileRoute } from "@tanstack/react-router";
import { showsSampleData } from "@/ledger/api/ledger";
import { logGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { DashboardRouteError } from "@/ledger/components/shell/dashboard-route-error";
import { EventPage } from "@/ledger/features/event/event-page";
import { eventOptions } from "@/ledger/queries/log-queries";
import { sourcesOptions } from "@/ledger/queries/source-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/events/$eventId")({
  loader: ({ context, params }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(eventOptions(params.eventId)),
      showsSampleData && queryClient.ensureQueryData(sourcesOptions()),
    ]),
  errorComponent: (props) => (
    <DashboardRouteError
      {...props}
      glyph={logGlyph}
      noun="event"
      section="Log"
    />
  ),
  component: EventRoute,
});

function EventRoute() {
  const { eventId } = Route.useParams();
  return <EventPage eventId={eventId} />;
}
