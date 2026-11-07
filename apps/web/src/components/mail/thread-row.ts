import type { Folder } from "@avazal/schema/mail/ai";
import type { ComponentType } from "react";
import { DraftThreadRow } from "@/components/mail/draft-thread-row";
import { InboxThreadRow } from "@/components/mail/inbox-thread-row";
import { RescueThreadRow } from "@/components/mail/rescue-thread-row";
import { WaitingThreadRow } from "@/components/mail/waiting-thread-row";
import { type MailView, matchView } from "@/mail/mail-view";
import type { ThreadRowProps } from "@/mail/thread-row-props";

type ThreadRowVariant = ComponentType<ThreadRowProps>;

const FOLDER_ROWS: Record<Folder, ThreadRowVariant> = {
  drafts: DraftThreadRow,
  rescue: RescueThreadRow,
};

export const threadRowFor = (view: MailView): ThreadRowVariant =>
  matchView<ThreadRowVariant>(view, {
    tab: (tab) => (tab === "waiting" ? WaitingThreadRow : InboxThreadRow),
    label: () => InboxThreadRow,
    folder: (folder) => FOLDER_ROWS[folder],
    scheduled: () => InboxThreadRow,
  });
