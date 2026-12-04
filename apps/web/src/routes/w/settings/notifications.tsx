import { createFileRoute } from "@tanstack/react-router";
import { NotificationsSection } from "@/components/settings/notifications/notifications-section";

export const Route = createFileRoute("/w/settings/notifications")({
  component: NotificationsSection,
});
