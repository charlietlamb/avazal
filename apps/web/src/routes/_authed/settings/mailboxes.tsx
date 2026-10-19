import { createFileRoute } from "@tanstack/react-router";
import { MailboxesSection } from "@/components/settings/mailboxes/mailboxes-section";
import { validateConnectResult } from "@/settings/connect-result";

export const Route = createFileRoute("/_authed/settings/mailboxes")({
  validateSearch: validateConnectResult,
  component: MailboxesSection,
});
