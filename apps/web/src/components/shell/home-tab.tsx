import { cn } from "@avazal/ui/lib/utils";
import { MailLink } from "@/components/mail/mail-link";
import { InboxIcon } from "@/components/mail/nav-icons";
import type { MailTarget } from "@/mail/mail-navigation";
import type { MailView } from "@/mail/mail-view";
import { sectionOf } from "@/mail/section-tabs";

const INBOX: MailTarget = { tab: "all" };
const BACK_TO_LIST: MailTarget = { thread: undefined };

export function HomeTab({
  active,
  view,
}: {
  readonly active: boolean;
  readonly view: MailView | null;
}) {
  const inInbox = view !== null && sectionOf(view) === null;
  return (
    <MailLink
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-7 shrink-0 items-center gap-2 rounded-md bg-tab pr-2.5 pl-2 text-ink-muted text-label leading-4 outline-none transition-surface hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:text-icon",
        active &&
          "bg-tab-active text-ink shadow-panel ring-1 ring-tab-edge ring-inset hover:bg-tab-active hover:text-ink [&_svg]:text-ink"
      )}
      data-design="home-tab"
      go={inInbox ? BACK_TO_LIST : INBOX}
    >
      <InboxIcon />
      Inbox
    </MailLink>
  );
}
