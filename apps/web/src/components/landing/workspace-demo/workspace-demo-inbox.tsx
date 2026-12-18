import type { ThreadRow } from "@avazal/schema/mail/ai";
import {
  MailAccountWireId,
  MailThreadWireId,
} from "@avazal/schema/mail/wire-ids";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { List } from "@avazal/ui/components/list/list";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { TrayIcon } from "@phosphor-icons/react";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";
import {
  type DemoPerson,
  dan,
  ines,
  sarah,
} from "@/components/landing/demo/demo-people";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { ThreadRowFace } from "@/components/mail/list/rows/thread-row-face";
import { MAIL_ROW } from "@/components/mail/shell/mail-row-style";
import { TAB_ORDER, TABS } from "@/mail/inbox/tabs";

const thread = (
  person: DemoPerson,
  subject: string,
  snippet: string,
  time: string,
  unread: boolean
): ThreadRow => ({
  accountId: MailAccountWireId.make("workspace-demo"),
  from: person.name,
  fromEmail: `${person.id}@example.com`,
  id: MailThreadWireId.make(subject),
  lastMessageAt: new Date(`2026-01-12T${time}:00`),
  messageCount: 1,
  snippet,
  subject,
  tab: "needs_reply",
  unread,
});

const THREADS = [
  {
    photo: sarah.image,
    row: thread(
      sarah,
      "Field guide preview",
      "Can I send the preview to our readers on Tuesday?",
      "11:08",
      true
    ),
  },
  {
    photo: dan.image,
    row: thread(
      dan,
      "Publication timing",
      "Does Thursday still work for publication?",
      "10:46",
      true
    ),
  },
  {
    photo: ines.image,
    row: thread(
      ines,
      "Final artwork",
      "Which image should lead the opening spread?",
      "09:32",
      false
    ),
  },
];

export function WorkspaceDemoInbox() {
  return (
    <>
      <HeaderBar className="border-b-0" size="pane">
        <TrayIcon aria-hidden className="size-4 shrink-0 text-icon" />
        <HeaderBar.Title>Inbox</HeaderBar.Title>
      </HeaderBar>
      <HomeTabBar className="px-4" label="Inbox" size="sm">
        {TAB_ORDER.map((tab) => (
          <HomeTab
            active={tab === "needs_reply"}
            key={tab}
            link={<button type="button" />}
          >
            {TABS[tab].label}
          </HomeTab>
        ))}
      </HomeTabBar>
      <div className="@container min-h-0 flex-1 overflow-y-auto px-2">
        <List aria-label="Threads" density="compact">
          <List.Heading className="items-center px-2 pb-0 text-ink-faint">
            Today
          </List.Heading>
          {THREADS.map(({ photo, row }, index) => (
            <List.Row
              className={cn(
                MAIL_ROW,
                "@max-lg:[&>span:nth-child(2)]:w-13 @max-lg:[&>span:nth-child(3)>span:first-child]:shrink @max-lg:[&>span:nth-child(3)>span:first-child]:truncate @max-lg:[&>span:nth-child(3)>span:last-child]:hidden"
              )}
              data-resting={index === 0 || undefined}
              key={row.id}
            >
              <ThreadRowFace
                photo={photo}
                preview={row.snippet}
                sender={row.from}
                thread={row}
              />
              <RowTime className="@max-lg:min-w-0">
                {clock12(row.lastMessageAt)}
              </RowTime>
            </List.Row>
          ))}
        </List>
      </div>
    </>
  );
}
