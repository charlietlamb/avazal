import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { plural } from "@avazal/ui/lib/text/plural";
import { type MailView, matchView } from "@/mail/state/mail-view";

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
        ? plural(page.drafts, "draft")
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
