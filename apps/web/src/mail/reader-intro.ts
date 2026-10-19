import type { InboxPage } from "@avazal/schema/mail";
import type { SmartLabel, Tab, TabCounts } from "@avazal/schema/mail-ai";
import { isLabelView, type MailView } from "@/mail/mail-view";

export interface ReaderIntro {
  readonly browsable: boolean;
  readonly subtitle: string;
  readonly title: string;
}

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

const elsewhere = (counts: TabCounts) =>
  `${counts.waiting} waiting on others · ${plural(counts.updates, "update", "updates")}`;

const INTROS: Record<Tab, (counts: TabCounts) => ReaderIntro> = {
  needs_reply: (counts) =>
    counts.needs_reply === 0
      ? {
          title: "You're all caught up",
          subtitle: elsewhere(counts),
          browsable: false,
        }
      : {
          title: `${counts.needs_reply} need${counts.needs_reply === 1 ? "s" : ""} a reply`,
          subtitle: elsewhere(counts),
          browsable: true,
        },
  waiting: (counts) => ({
    title:
      counts.waiting === 0
        ? "Not waiting on anyone"
        : `Waiting on ${plural(counts.waiting, "reply", "replies")}`,
    subtitle: "Threads you replied to more than 2 days ago",
    browsable: counts.waiting > 0,
  }),
  updates: (counts) => ({
    title:
      counts.updates === 0
        ? "No updates"
        : plural(counts.updates, "update", "updates"),
    subtitle: "None of these need a reply",
    browsable: counts.updates > 0,
  }),
  other: (counts) => ({
    title:
      counts.other === 0
        ? "Nothing else here"
        : plural(counts.other, "other thread", "other threads"),
    subtitle: "Mail that might not need you",
    browsable: counts.other > 0,
  }),
};

export const readerIntro = (tab: Tab, counts: TabCounts) => INTROS[tab](counts);

const labelIntro = (label: SmartLabel, count: number): ReaderIntro => ({
  title:
    count === 0
      ? `Nothing labeled ${label.name}`
      : `${plural(count, "thread", "threads")} in ${label.name}`,
  subtitle: "Avazal applies this label from your description",
  browsable: count > 0,
});

export const viewIntro = (
  view: MailView,
  label: SmartLabel | null,
  page: InboxPage | null
): ReaderIntro | null => {
  if (!page?.mailboxes.length) {
    return null;
  }
  if (!isLabelView(view)) {
    return readerIntro(view.tab, page.counts);
  }
  return label ? labelIntro(label, page.threads.length) : null;
};
