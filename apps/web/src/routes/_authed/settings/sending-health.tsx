import { createFileRoute } from "@tanstack/react-router";
import { SendingHealthSection } from "@/components/settings/sending-health/sending-health-section";
import { validateConnectResult } from "@/settings/mailboxes/connect-result";

export const Route = createFileRoute("/_authed/settings/sending-health")({
  validateSearch: validateConnectResult,
  component: SendingHealthSection,
});
