import { createFileRoute } from "@tanstack/react-router";
import { SendingHealthSection } from "@/components/settings/sending-health/sending-health-section";

export const Route = createFileRoute("/_authed/settings/sending-health")({
  component: SendingHealthSection,
});
