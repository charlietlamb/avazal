import type { ThreadRow } from "@avazal/schema/mail-ai";
import type { ThreadTab } from "@/tabs/tab-model";

export const threadTabOf = (row: ThreadRow): ThreadTab => ({
  id: row.id,
  subject: row.subject,
  from: row.from,
  fromEmail: row.fromEmail,
});
