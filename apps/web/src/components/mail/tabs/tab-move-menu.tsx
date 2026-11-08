import type { ThreadDetail } from "@avazal/schema/mail/ai";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { DoneIcon } from "@/components/icons/app-icons";
import { TAB_CHIP, TabChipFace } from "@/components/mail/tabs/tab-chip-face";
import { TabDot } from "@/components/mail/tabs/tab-dot";
import { useRunCommand } from "@/mail/commands/use-run-command";
import { MOVE_TARGETS, TABS } from "@/mail/inbox/tabs";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/state/use-mail-ui";
import { useMailActions } from "@/mail/threads/mail-actions";
import { threadSender } from "@/mail/threads/thread-row-text";
import { useMoveToast } from "@/mail/toasts/use-move-toast";

export function TabMoveMenu({ detail }: { readonly detail: ThreadDetail }) {
  const { setOverride, overridePending } = useMailActions();
  const open = useMailUiSelect((state) => state.overlay === "move");
  const dispatch = useMailUiDispatch();
  const move = useMoveToast();
  const run = useRunCommand();
  const { thread, sender } = detail;
  const name = threadSender(thread);
  return (
    <DropdownMenu
      onOpenChange={(next) =>
        dispatch({ type: "overlay", overlay: next ? "move" : "none" })
      }
      open={open}
    >
      <DropdownMenuTrigger
        aria-label={`Sorted as ${TABS[thread.tab].label}. Move mail from ${name}`}
        className={cn(
          TAB_CHIP,
          "cursor-pointer outline-none transition-colors hover:bg-selected",
          FOCUS_RING,
          "data-popup-open:bg-chip data-popup-open:[&_svg]:rotate-180"
        )}
        data-design="tab-chip"
        disabled={overridePending}
      >
        <TabChipFace row={thread} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-58"
        data-design="menu"
        onKeyDown={(event) => {
          const tab = MOVE_TARGETS[Number(event.key) - 1];
          if (tab !== undefined) {
            event.preventDefault();
            dispatch({ type: "overlay", overlay: "none" });
            move(thread, sender.override, tab);
          }
        }}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Move to</DropdownMenuLabel>
          {MOVE_TARGETS.map((tab, index) => (
            <DropdownMenuItem
              className={cn(tab === thread.tab && "bg-menu-selected")}
              key={tab}
              onClick={() => move(thread, sender.override, tab)}
            >
              <TabDot tab={tab} />
              <span className="flex-1">{TABS[tab].label}</span>
              {tab === thread.tab ? (
                <DoneIcon className="text-ink-muted" />
              ) : null}
              <DropdownMenuShortcut>{index + 1}</DropdownMenuShortcut>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => run("thread.done")}>
          <DoneIcon className="text-ink-muted" />
          <span className="flex-1">Done</span>
          <DropdownMenuShortcut>E</DropdownMenuShortcut>
        </DropdownMenuItem>
        {sender.override ? (
          <DropdownMenuItem onClick={() => setOverride(detail.thread, null)}>
            <span className="size-3" />
            <span className="flex-1">Let Avazal decide</span>
          </DropdownMenuItem>
        ) : null}
        <p className={cn(MENU_NOTE, "h-7")}>Learns from your moves</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
