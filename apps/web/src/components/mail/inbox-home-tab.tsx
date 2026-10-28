import { cn } from "@avazal/ui/lib/utils";
import { MailLink } from "@/components/mail/mail-link";
import { InboxIcon } from "@/components/mail/nav-icons";
import { TabFace } from "@/components/tabs/tab-face";
import { TabSlot } from "@/components/tabs/tab-slot";
import { ACTIVE_TAB, TAB } from "@/components/tabs/tab-styles";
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
      className={cn(TAB, "@max-2xl/titlebar:hidden", active && ACTIVE_TAB)}
      data-design="home-tab"
      go={inInbox ? BACK_TO_LIST : INBOX}
    >
      <TabFace active={active} mark={<InboxIcon />} title="Inbox" />
      <TabSlot active={active} indicator={null} />
    </MailLink>
  );
}
