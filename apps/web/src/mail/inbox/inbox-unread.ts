import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { inboxQuery } from "@/mail/data/mail-queries";

export const inboxCountsQuery = () => inboxQuery({ tab: "needs_reply" });

export const inboxUnread = (page: InboxPage | null | undefined): number =>
  page?.primaryUnread ?? 0;
