import type { InboxTab, Tab } from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { CheckIcon } from "@phosphor-icons/react";
import { PaneState } from "@/components/mail/list/pane-state";
import { QuietButton } from "@/components/mail/list/quiet-button";
import { MailLink } from "@/components/mail/shell/mail-link";
import { INBOX_TABS, TABS } from "@/mail/inbox/tabs";

const ELSEWHERE: Record<InboxTab, readonly Tab[]> = {
  all: [],
  needs_reply: ["updates", "other"],
  updates: ["needs_reply", "other"],
  other: ["needs_reply", "updates"],
};

export function InboxEmpty({
  page,
  tab,
}: {
  readonly page: InboxPage;
  readonly tab: InboxTab;
}) {
  const elsewhere = ELSEWHERE[tab].find((other) => page.counts[other] > 0);
  return (
    <PaneState icon={CheckIcon} title={INBOX_TABS[tab].empty}>
      {elsewhere === undefined ? undefined : (
        <QuietButton
          nativeButton={false}
          render={<MailLink go={{ tab: elsewhere }} />}
        >
          Open {TABS[elsewhere].label}
          <span className="text-ink-faint text-xs leading-4">
            {page.counts[elsewhere]}
          </span>
        </QuietButton>
      )}
    </PaneState>
  );
}
