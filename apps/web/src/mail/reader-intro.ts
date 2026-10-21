import type { InboxPage } from "@avazal/schema/mail";
import type {
  Folder,
  InboxTab,
  SmartLabel,
  Tab,
  TabCounts,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import type { CommandId } from "@/mail/keymap";
import { type MailView, matchView } from "@/mail/mail-view";

interface ReaderHint {
  readonly commands: readonly CommandId[];
  readonly label: string;
}

export interface ReaderIntro {
  readonly hints: readonly ReaderHint[];
  readonly subtitle: string;
  readonly title: string;
}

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

const ELSEWHERE: readonly ReaderHint[] = [
  { label: "Go to inbox", commands: ["go.inbox"] },
  ...COMMON,
];

const browseWhen = (count: number) => (count > 0 ? BROWSE : ELSEWHERE);

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

const elsewhere = (counts: TabCounts) =>
  counts.waiting === 0 && counts.updates === 0
    ? "Nothing waiting on others and no new updates"
    : `${counts.waiting} waiting on others · ${plural(counts.updates, "update needs", "updates need")} no reply`;

const needsReplySubtitle = (counts: TabCounts, drafts: number) =>
  drafts > 0
    ? `${plural(drafts, "draft is", "drafts are")} ready for review`
    : elsewhere(counts);

const INTROS: Record<Tab, (counts: TabCounts, drafts: number) => ReaderIntro> =
  {
    needs_reply: (counts, drafts) =>
      counts.needs_reply === 0
        ? {
            title: "You're all caught up",
            subtitle: elsewhere(counts),
            hints: CAUGHT_UP,
          }
        : {
            title: `${counts.needs_reply} need${counts.needs_reply === 1 ? "s" : ""} a reply`,
            subtitle: needsReplySubtitle(counts, drafts),
            hints: BROWSE,
          },
    waiting: (counts) => ({
      title:
        counts.waiting === 0
          ? "Not waiting on anyone"
          : `Waiting on ${plural(counts.waiting, "reply", "replies")}`,
      subtitle: "Threads you replied to more than 2 days ago",
      hints: browseWhen(counts.waiting),
    }),
    updates: (counts) => ({
      title:
        counts.updates === 0
          ? "No updates"
          : plural(counts.updates, "update", "updates"),
      subtitle: "None of these need a reply",
      hints: browseWhen(counts.updates),
    }),
    other: (counts) => ({
      title:
        counts.other === 0
          ? "Nothing else here"
          : plural(counts.other, "other thread", "other threads"),
      subtitle: "Mail that might not need you",
      hints: browseWhen(counts.other),
    }),
  };

export const readerIntro = (tab: InboxTab, counts: TabCounts, drafts = 0) =>
  INTROS[tab === "all" ? "needs_reply" : tab](counts, drafts);

const REVIEWABLE = new Set(["Ready", "Stale"]);

export const hasDraftToReview = (thread: ThreadRow) =>
  thread.draft !== undefined && REVIEWABLE.has(thread.draft.status);

export const draftsToReview = (threads: readonly ThreadRow[]) =>
  threads.filter(hasDraftToReview).length;

const labelIntro = (label: SmartLabel, count: number): ReaderIntro => ({
  title:
    count === 0
      ? `Nothing labeled ${label.name}`
      : `${plural(count, "thread", "threads")} in ${label.name}`,
  subtitle: "Avazal applies this label from your description",
  hints: browseWhen(count),
});

const draftsIntro = (count: number): ReaderIntro => ({
  title: count === 0 ? "No drafts" : plural(count, "draft", "drafts"),
  subtitle: "Replies Avazal wrote and messages you started",
  hints: browseWhen(count),
});

const rescueIntro = (count: number): ReaderIntro => ({
  title:
    count === 0
      ? "Nothing from your contacts in spam"
      : plural(count, "thread", "threads"),
  subtitle: "Mail Gmail put in spam from people you've written to",
  hints: browseWhen(count),
});

const FOLDER_INTROS: Record<Folder, (count: number) => ReaderIntro> = {
  drafts: draftsIntro,
  rescue: rescueIntro,
};

const scheduledIntro = (count: number): ReaderIntro => ({
  title: count === 0 ? "Nothing scheduled" : plural(count, "send", "sends"),
  subtitle: "Mail you set to send later",
  hints: count > 0 ? BROWSE : ELSEWHERE,
});

export const viewIntro = (
  view: MailView,
  label: SmartLabel | null,
  page: InboxPage | null,
  listedCount = 0
): ReaderIntro | null => {
  if (!page?.mailboxes.length) {
    return null;
  }
  return matchView<ReaderIntro | null>(view, {
    tab: (tab) => readerIntro(tab, page.counts, draftsToReview(page.threads)),
    label: () => (label ? labelIntro(label, page.threads.length) : null),
    folder: (folder) =>
      FOLDER_INTROS[folder](
        folder === "drafts"
          ? page.threads.length + listedCount
          : page.threads.length
      ),
    scheduled: () => scheduledIntro(listedCount),
  });
};
