import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { useQuery } from "@tanstack/react-query";
import { inboxCountsQuery } from "@/mail/inbox/inbox-unread";
import { type MailView, mailboxOf } from "@/mail/state/mail-view";

export function useSidebarPage(page: InboxPage | null, view: MailView) {
  const unscoped =
    useQuery({ ...inboxCountsQuery(), enabled: false }).data ?? null;
  return mailboxOf(view) === undefined
    ? (page ?? unscoped)
    : (unscoped ?? page);
}
