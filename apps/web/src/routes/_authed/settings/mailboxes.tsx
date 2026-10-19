import { createFileRoute } from "@tanstack/react-router";
import { MailboxesSection } from "@/components/settings/mailboxes/mailboxes-section";

export const Route = createFileRoute("/_authed/settings/mailboxes")({
  component: MailboxesSection,
});
