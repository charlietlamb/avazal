import type { ThreadRow } from "@avazal/schema/mail/ai";
import { sectionOf } from "@/mail/inbox/section-tabs";
import type { MailView } from "@/mail/state/mail-view";
import { threadTabOf } from "@/mail/threads/thread-tab";
import { useEnsureTab } from "@/tabs/navigation/use-ensure-tab";
import {
  isThreadTab,
  MAIL_HOME_TAB,
  type Section,
  sectionTab,
} from "@/tabs/store/tab-schema";
import { openInNewTab, rememberTab, returnTab } from "@/tabs/store/tab-store";

/* Back from an email: its tab becomes the list it was opened from. */
export const returnToList = (threadId: string, view: MailView) => {
  const section = sectionOf(view);
  returnTab(threadId, section === null ? MAIL_HOME_TAB : sectionTab(section));
};

export function useMailTabs({
  readerOpen,
  row,
  section,
}: {
  readonly readerOpen: boolean;
  readonly row: ThreadRow | null;
  readonly section: Section | null;
}) {
  useEnsureTab(row === null ? null : threadTabOf(row), (tab) => {
    if (isThreadTab(tab)) {
      rememberTab(tab);
    }
  });
  useEnsureTab(section === null ? null : sectionTab(section));
  useEnsureTab(
    !readerOpen && section === null ? MAIL_HOME_TAB : null,
    openInNewTab
  );
}
