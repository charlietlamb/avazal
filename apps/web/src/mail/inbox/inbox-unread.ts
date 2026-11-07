import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { inboxQuery } from "@/mail/data/mail-queries";

export const inboxUnreadQuery = () => inboxQuery({ tab: "needs_reply" });

export const inboxUnread = (page: InboxPage | null | undefined): number =>
  page?.unreadCounts.needs_reply ?? 0;
