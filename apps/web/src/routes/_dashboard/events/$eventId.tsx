import { createFileRoute } from "@tanstack/react-router";
import { EventPage } from "@/ledger/features/event/event-page";
import { eventOptions } from "@/ledger/queries/event-queries";
import { sourcesOptions } from "@/ledger/queries/source-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/events/$eventId")({
  loader: ({ context, params }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(eventOptions(params.eventId)),
      queryClient.ensureQueryData(sourcesOptions()),
    ]),
  component: EventRoute,
});

function EventRoute() {
  const { eventId } = Route.useParams();
  return <EventPage eventId={eventId} />;
}
