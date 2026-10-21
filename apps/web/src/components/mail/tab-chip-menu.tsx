import type { ThreadDetail } from "@avazal/schema/mail-ai";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import { ChevronIcon } from "@/components/mail/nav-icons";
import { TabDot } from "@/components/mail/tab-dot";
import { senderName } from "@/mail/addresses";
import { useMailActions } from "@/mail/mail-actions";
import { MOVE_TARGETS, TABS } from "@/mail/tabs";

export function TabChipMenu({ detail }: { readonly detail: ThreadDetail }) {
  const { setOverride, overridePending } = useMailActions();
  const { thread, sender } = detail;
  const name = senderName(thread.from, thread.fromEmail);
  const movedTo = sender.override?._tag === "Move" ? sender.override.tab : null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Sorted as ${TABS[thread.tab].label}. Change where mail from ${name} goes`}
        className="mx-2 flex h-6 cursor-pointer items-center gap-1.5 rounded-[5px] bg-chip pr-1.5 pl-2 font-medium text-ink text-xs leading-4 outline-none transition-colors hover:bg-selected focus-visible:ring-2 focus-visible:ring-ring/30 data-popup-open:bg-selected [&_svg]:text-ink-faint data-popup-open:[&_svg]:rotate-180"
        data-design="tab-chip"
        disabled={overridePending}
      >
        <TabDot tab={thread.tab} />
        {TABS[thread.tab].label}
        <ChevronIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <p className={cn("truncate", MENU_NOTE)}>
            Always sort mail from {name} into
          </p>
          {MOVE_TARGETS.map((tab) => (
            <DropdownMenuItem
              key={tab}
              onClick={() => setOverride(detail.thread, { _tag: "Move", tab })}
            >
              <span className="flex size-4 items-center justify-center">
                <TabDot tab={tab} />
              </span>
              <span className="flex-1">{TABS[tab].label}</span>
              {movedTo === tab ? <CheckIcon className="size-3.5" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        {sender.override ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setOverride(detail.thread, null)}>
              <span className="size-4" />
              Let Avazal decide
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
