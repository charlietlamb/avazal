import type { InboxPage } from "@avazal/schema/inbox-api";
import { inboxQuery } from "@/mail/mail-queries";

export const inboxUnreadQuery = () => inboxQuery({ tab: "needs_reply" });

export const inboxUnread = (page: InboxPage | null | undefined): number =>
  page?.unreadCounts.needs_reply ?? 0;
