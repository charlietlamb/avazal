import { cn } from "@avazal/ui/lib/utils";
import { MailLink } from "@/components/mail/mail-link";
import { InboxIcon } from "@/components/mail/nav-icons";
import { ACTIVE_HOME_TAB, HOME_TAB } from "@/components/tabs/tab-styles";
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
      className={cn(HOME_TAB, active && ACTIVE_HOME_TAB)}
      data-design="home-tab"
      go={inInbox ? BACK_TO_LIST : INBOX}
    >
      <InboxIcon />
      Inbox
    </MailLink>
  );
}
