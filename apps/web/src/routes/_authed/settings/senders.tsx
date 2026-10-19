import { createFileRoute } from "@tanstack/react-router";
import { SendersSection } from "@/components/settings/senders/senders-section";

export const Route = createFileRoute("/_authed/settings/senders")({
  component: SendersSection,
});
