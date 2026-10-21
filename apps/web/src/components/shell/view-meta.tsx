import type { InboxPage } from "@avazal/schema/mail";
import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { type MailView, matchView } from "@/mail/mail-view";

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export function ViewMeta({
  page,
  scheduled,
  view,
}: {
  readonly page: InboxPage | null;
  readonly scheduled: readonly ScheduledSend[] | null;
  readonly view: MailView;
}) {
  const text = matchView<string | null>(view, {
    tab: () => null,
    label: () => null,
    folder: (folder) => {
      if (page === null) {
        return null;
      }
      return folder === "drafts"
        ? plural(page.drafts, "draft", "drafts")
        : `${page.rescue} found in spam`;
    },
    scheduled: () =>
      scheduled === null ? null : `${scheduled.length} scheduled`,
  });
  return text === null ? null : (
    <span
      className="px-2 font-medium text-ink-faint text-xs leading-4"
      data-design="view-meta"
    >
      {text}
    </span>
  );
}
