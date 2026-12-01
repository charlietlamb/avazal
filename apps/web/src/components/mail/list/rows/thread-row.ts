import type { ComponentType } from "react";
import { DraftThreadRow } from "@/components/mail/list/rows/draft-thread-row";
import { InboxThreadRow } from "@/components/mail/list/rows/inbox-thread-row";
import { type MailView, matchView } from "@/mail/state/mail-view";
import type { ThreadRowProps } from "@/mail/threads/thread-row-props";

type ThreadRowVariant = ComponentType<ThreadRowProps>;

export const threadRowFor = (view: MailView): ThreadRowVariant =>
  matchView<ThreadRowVariant>(view, {
    tab: () => InboxThreadRow,
    folder: (folder) => (folder === "drafts" ? DraftThreadRow : InboxThreadRow),
    scheduled: () => InboxThreadRow,
  });
