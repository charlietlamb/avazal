import { createFileRoute } from "@tanstack/react-router";
import {
  SENDING_HEALTH_STATES,
  type SendingHealthState,
} from "@/components/dev/sending-health-fixtures";
import { SendingHealthPreview } from "@/components/dev/sending-health-preview";

const isState = (value: unknown): value is SendingHealthState =>
  SENDING_HEALTH_STATES.some((state) => state === value);

export const Route = createFileRoute("/dev/sending-health")({
  validateSearch: (search: {
    readonly state?: unknown;
  }): { readonly state: SendingHealthState } => ({
    state: isState(search.state) ? search.state : "design",
  }),
  component: DevSendingHealthRoute,
});

function DevSendingHealthRoute() {
  const { state } = Route.useSearch();
  return <SendingHealthPreview state={state} />;
}
