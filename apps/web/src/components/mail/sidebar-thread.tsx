import type { ThreadRow } from "@avazal/schema/mail-ai";
import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { cn } from "@avazal/ui/lib/utils";
import { MailLink } from "@/components/mail/mail-link";
import { SIDEBAR_ITEM } from "@/components/mail/sidebar-nav-item";
import { listTime } from "@/mail/mail-time";

export function SidebarThread({
  active,
  now,
  thread,
}: {
  readonly active: boolean;
  readonly now: Date;
  readonly thread: ThreadRow;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={cn(
          SIDEBAR_ITEM,
          "pl-8",
          thread.unread && "font-semibold text-ink"
        )}
        isActive={active}
        render={<MailLink go={{ thread: thread.id }} />}
      >
        <span className="flex-1 truncate" dir="auto">
          {thread.subject || "(no subject)"}
        </span>
        {thread.waiting ? (
          <span className="flex h-4 shrink-0 items-center rounded-[3px] bg-selected px-[5px] font-normal text-[11px] text-ink-muted leading-[14px]">
            Waiting
          </span>
        ) : null}
        <span className="min-w-7 shrink-0 text-right font-normal text-[11px] text-ink-faint tabular-nums leading-[14px]">
          {listTime(thread.lastMessageAt, now)}
        </span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
