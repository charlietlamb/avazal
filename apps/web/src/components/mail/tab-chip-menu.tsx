import type { ThreadDetail, ThreadRow } from "@avazal/schema/mail-ai";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { ChevronIcon, DoneIcon } from "@/components/mail/nav-icons";
import { TabDot } from "@/components/mail/tab-dot";
import { useMailActions } from "@/mail/mail-actions";
import { MOVE_TARGETS, TABS } from "@/mail/tabs";
import { threadSender } from "@/mail/thread-row-text";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";
import { useMoveToast } from "@/mail/use-move-toast";
import { useRunCommand } from "@/mail/use-run-command";

const CHIP =
  "mx-2 flex h-6 items-center gap-1.5 rounded-item bg-chip pr-1.5 pl-2 font-medium text-ink text-xs leading-4 [&_svg]:text-ink-faint";

function ChipFace({ row }: { readonly row: ThreadRow }) {
  return (
    <>
      <TabDot tab={row.tab} />
      {TABS[row.tab].label}
      <ChevronIcon />
    </>
  );
}

export function TabChipMenu({
  detail,
  row,
}: {
  readonly detail: ThreadDetail | null;
  readonly row: ThreadRow | null;
}) {
  if (row === null) {
    return null;
  }
  return detail === null ? (
    <span className={CHIP} data-design="tab-chip">
      <ChipFace row={row} />
    </span>
  ) : (
    <MoveMenu detail={detail} />
  );
}

function MoveMenu({ detail }: { readonly detail: ThreadDetail }) {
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
          CHIP,
          "cursor-pointer outline-none transition-colors hover:bg-selected",
          FOCUS_RING,
          "data-popup-open:bg-chip data-popup-open:[&_svg]:rotate-180"
        )}
        data-design="tab-chip"
        disabled={overridePending}
      >
        <ChipFace row={thread} />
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
