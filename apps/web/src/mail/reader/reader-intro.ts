import type {
  Folder,
  InboxTab,
  Tab,
  TabCounts,
  ThreadRow,
} from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { plural } from "@avazal/ui/lib/text/plural";
import type { ShortcutId } from "@/keyboard/shortcuts";
import { type MailView, matchView } from "@/mail/state/mail-view";

interface ReaderHint {
  readonly commands: readonly ShortcutId[];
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
  { label: "Skim updates", commands: ["go.updates"] },
  ...COMMON,
];

const ELSEWHERE: readonly ReaderHint[] = [
  { label: "Go to inbox", commands: ["go.inbox"] },
  ...COMMON,
];

const browseWhen = (count: number) => (count > 0 ? BROWSE : ELSEWHERE);

const elsewhere = (counts: TabCounts) =>
  counts.updates === 0
    ? "No new updates"
    : `${plural(counts.updates, "update needs", "updates need")} no reply`;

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
            title: `${plural(counts.needs_reply, "needs", "need")} a reply`,
            subtitle: needsReplySubtitle(counts, drafts),
            hints: BROWSE,
          },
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

const draftsIntro = (count: number): ReaderIntro => ({
  title: count === 0 ? "No drafts" : plural(count, "draft", "drafts"),
  subtitle: "Replies Avazal wrote and messages you started",
  hints: browseWhen(count),
});

const sentIntro = (count: number): ReaderIntro => ({
  title: count === 0 ? "Nothing sent yet" : plural(count, "thread", "threads"),
  subtitle: "Threads where you sent the last message",
  hints: browseWhen(count),
});

const FOLDER_INTROS: Record<Folder, (count: number) => ReaderIntro> = {
  drafts: draftsIntro,
  sent: sentIntro,
};

const scheduledIntro = (count: number): ReaderIntro => ({
  title: count === 0 ? "Nothing scheduled" : plural(count, "send", "sends"),
  subtitle: "Mail you set to send later",
  hints: count > 0 ? BROWSE : ELSEWHERE,
});

export const viewIntro = (
  view: MailView,
  page: InboxPage | null,
  listedCount = 0
): ReaderIntro | null => {
  if (!page?.mailboxes.length) {
    return null;
  }
  return matchView<ReaderIntro | null>(view, {
    tab: (tab) => readerIntro(tab, page.counts, draftsToReview(page.threads)),
    folder: (folder) =>
      FOLDER_INTROS[folder](page.threads.length + listedCount),
    scheduled: () => scheduledIntro(listedCount),
  });
};
