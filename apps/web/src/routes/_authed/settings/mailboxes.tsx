import { createFileRoute } from "@tanstack/react-router";
import { MailboxesSection } from "@/components/settings/mailboxes/mailboxes-section";
import { validateConnectResult } from "@/settings/mailboxes/connect-result";
import { requireFeature } from "@/workspace-features/require-feature";

export const Route = createFileRoute("/_authed/settings/mailboxes")({
  validateSearch: validateConnectResult,
  beforeLoad: ({ context }) => requireFeature(context.session, "google"),
  component: MailboxesSection,
});
