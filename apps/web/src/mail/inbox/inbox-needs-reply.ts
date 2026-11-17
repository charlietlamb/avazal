import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { inboxQuery } from "@/mail/data/mail-queries";

export const inboxNeedsReplyQuery = () => inboxQuery({ tab: "needs_reply" });

export const inboxNeedsReply = (page: InboxPage | null | undefined): number =>
  page?.counts.needs_reply ?? 0;
