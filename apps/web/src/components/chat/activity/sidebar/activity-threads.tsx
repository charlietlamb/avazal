import type { ThreadsPage } from "@avazal/schema/chat/api/read";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import { threadView } from "@/chat/activity/activity-stops";
import type { OpenThread } from "@/chat/activity/open-thread";
import { conversationTitle, speakerOf } from "@/chat/directory/chat-directory";
import { threadDays } from "@/chat/messages/thread-rows";
import { useRevealActive } from "@/components/chat/activity/list/use-reveal-active";
import { ChatLink } from "@/components/chat/chat-link";
import { ListEnd } from "@/components/chat/home/list-end";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ActivityThreads({
  more,
  open,
  page,
}: {
  readonly more: (() => void) | null;
  readonly open: OpenThread | null;
  readonly page: ThreadsPage;
}) {
  const { members, now } = useChatDirectory();
  const ref = useRef<HTMLElement>(null);
  useRevealActive(ref, open?.threadId ?? null);
  return (
    <nav
      aria-label="Followed threads"
      className="flex min-w-0 flex-1 flex-col overflow-y-auto px-2 pt-2.5 pb-4 [scrollbar-gutter:stable] [&_[data-active]]:scroll-my-10"
      ref={ref}
    >
      {threadDays(page, now).map((day) => (
        <div className="flex flex-col not-first:pt-3" key={day.key}>
          <h3 className="flex h-7 items-center px-2 font-medium text-ink-faint text-xs">
            {day.label}
          </h3>
          <SidebarMenu className="gap-px">
            {day.items.map((row) => {
              const speaker = speakerOf(row.latest.author, members);
              const unread = row.newReplies > 0;
              return (
                <SidebarItem key={row.key}>
                  <SidebarItem.Button
                    active={row.thread.threadId === open?.threadId}
                    className={cn("h-7", unread && "font-semibold text-ink")}
                    render={
                      <ChatLink
                        title={
                          row.conversation === null
                            ? undefined
                            : `Thread in ${conversationTitle(row.conversation, members)}`
                        }
                        to={threadView(row.thread)}
                      />
                    }
                  >
                    <ChatAvatar
                      className="rounded-xs text-2xs"
                      size="row"
                      speaker={speaker}
                    />
                    <span className="flex-1 truncate">{row.preview}</span>
                    <SidebarItem.Slot variant="count">
                      {unread ? row.newReplies : null}
                    </SidebarItem.Slot>
                  </SidebarItem.Button>
                </SidebarItem>
              );
            })}
          </SidebarMenu>
        </div>
      ))}
      <ListEnd onReach={more} />
    </nav>
  );
}
