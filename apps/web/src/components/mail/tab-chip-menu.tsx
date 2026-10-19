import type { ThreadDetail } from "@avazal/schema/mail-ai";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { CheckIcon } from "@phosphor-icons/react";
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
        className="flex h-[22px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[5px] px-2 text-ink-secondary text-xs leading-4 shadow-[inset_0_0_0_1px_var(--ring-line)] transition-colors hover:bg-selected data-popup-open:bg-selected"
        disabled={overridePending}
      >
        <TabDot className="size-1.5" tab={thread.tab} />
        {TABS[thread.tab].label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <p className="truncate px-2 pt-1 pb-1.5 text-ink-faint text-xs leading-4">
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
