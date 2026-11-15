import type { ThreadRow } from "@avazal/schema/mail/ai";
import type { MailView } from "@/mail/state/mail-view";

export interface ThreadRowProps {
  readonly now: Date;
  readonly photo: string | null;
  readonly thread: ThreadRow;
  readonly view: MailView;
}
