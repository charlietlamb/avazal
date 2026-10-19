import { createFileRoute } from "@tanstack/react-router";
import { MailPage } from "@/components/mail/mail-page";
import { validateMailSearch } from "@/mail/mail-search";

export const Route = createFileRoute("/_authed/inbox")({
  validateSearch: validateMailSearch,
  component: InboxRoute,
});

function InboxRoute() {
  const { tab, thread } = Route.useSearch();
  return <MailPage tab={tab} threadId={thread ?? null} />;
}
