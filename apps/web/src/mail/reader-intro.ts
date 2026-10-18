import type { CommandId } from "@/mail/keymap";
import type { MailCounts } from "@/mail/mail-selectors";
import { type ViewId, viewById } from "@/mail/views";

interface ReaderHint {
  readonly commands: readonly CommandId[];
  readonly label: string;
}

export interface ReaderIntro {
  readonly hints: readonly ReaderHint[];
  readonly subtitle: string;
  readonly title: string;
}

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

const COMMON: readonly ReaderHint[] = [
  { label: "Compose", commands: ["compose.open"] },
  { label: "Command menu", commands: ["menu.toggle"] },
];

const BROWSE: readonly ReaderHint[] = [
  { label: "Open first", commands: ["thread.open"] },
  { label: "Move down / up", commands: ["thread.next", "thread.prev"] },
  ...COMMON,
];

const CAUGHT_UP: readonly ReaderHint[] = [
  { label: "View waiting", commands: ["go.waiting"] },
  { label: "Skim updates", commands: ["go.updates"] },
  ...COMMON,
];

const needsReplyIntro = (counts: MailCounts): ReaderIntro =>
  counts.needsReply === 0
    ? {
        title: "You're all caught up",
        subtitle: `${counts.waiting} waiting on others · ${counts.updates} updates need no reply`,
        hints: CAUGHT_UP,
      }
    : {
        title: `${counts.needsReply} need${counts.needsReply === 1 ? "s" : ""} a reply`,
        subtitle: `${plural(counts.draftsReady, "draft is", "drafts are")} ready for review`,
        hints: BROWSE,
      };

const SUBTITLES: Partial<Record<ViewId, string>> = {
  waiting: "Follow-ups go out if nobody replies",
  updates: "None of these need a reply",
};

export const readerIntro = (
  view: ViewId,
  counts: MailCounts,
  threadCount: number
): ReaderIntro => {
  if (view === "needs-reply") {
    return needsReplyIntro(counts);
  }
  const label = viewById(view).label;
  return {
    title:
      threadCount === 0
        ? `Nothing in ${label}`
        : plural(threadCount, "thread", "threads"),
    subtitle: SUBTITLES[view] ?? label,
    hints: threadCount === 0 ? CAUGHT_UP : BROWSE,
  };
};
