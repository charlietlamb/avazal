import type { SmartLabel, ThreadRow } from "@avazal/schema/mail/ai";
import type { MailView } from "@/mail/state/mail-view";

export interface ThreadRowProps {
  readonly labels: readonly SmartLabel[];
  readonly now: Date;
  readonly photo: string | null;
  readonly thread: ThreadRow;
  readonly view: MailView;
}
