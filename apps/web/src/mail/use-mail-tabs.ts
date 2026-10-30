import type { ThreadRow } from "@avazal/schema/mail-ai";
import {
  isThreadTab,
  MAIL_HOME_TAB,
  type Section,
  sectionTab,
} from "@/tabs/tab-model";
import { openInNewTab, rememberTab } from "@/tabs/tab-store";
import { useEnsureTab } from "@/tabs/use-ensure-tab";

const threadTabOf = (row: ThreadRow | null) =>
  row === null
    ? null
    : {
        id: row.id,
        subject: row.subject,
        from: row.from,
        fromEmail: row.fromEmail,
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
  useEnsureTab(threadTabOf(row), (tab) => {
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
